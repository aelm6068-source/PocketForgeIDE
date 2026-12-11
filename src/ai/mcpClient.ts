// src/ai/mcpClient.ts
// عميل MCP بسيط على Streamable HTTP (JSON-RPC فوق POST). الشبكة بتتحقن علشان تتختبر.
// بيدعم ردود JSON وردود SSE (الرد كله بيتقرا مرة واحدة). مش بيدعم الصيغة القديمة HTTP+SSE ولا الاتصال المفتوح للإشعارات.
export interface McpConn {
  url: string;
  token?: string;
}
export interface McpDeps {
  fetchFn: typeof fetch;
  timeoutMs?: number;
}
export interface McpRemoteTool {
  name: string;
  description: string;
  inputSchema: unknown;
}

export class McpError extends Error {}

const PROTOCOL = '2025-06-18';
export const MAX_TOOLS_PER_SERVER = 40;
const MAX_PAGES = 3;
const MAX_RESPONSE_CHARS = 2_000_000;

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i;

// رابط سيرفر مقبول: https فقط ومش عنوان محلي أو داخلي
export function validateMcpUrl(raw: string): { ok: true; url: string } | { ok: false; reason: 'format' | 'https' | 'private' } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, reason: 'format' };
  }
  if (u.protocol !== 'https:') return { ok: false, reason: 'https' };
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!host.includes('.') || host.includes(':') || PRIVATE_HOST.test(host)) return { ok: false, reason: 'private' };
  if (u.username || u.password) return { ok: false, reason: 'format' };
  return { ok: true, url: u.toString() };
}

function parseSse(text: string): unknown[] {
  const out: unknown[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data.trim()) continue;
    try {
      out.push(JSON.parse(data));
    } catch {
      /* حدث مش JSON: نتجاهله */
    }
  }
  return out;
}

interface RpcState {
  session?: string;
  version?: string;
}

async function post(deps: McpDeps, conn: McpConn, st: RpcState, body: unknown): Promise<Response> {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), deps.timeoutMs ?? 20000) : null;
  try {
    return await deps.fetchFn(conn.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(conn.token ? { Authorization: `Bearer ${conn.token}` } : {}),
        ...(st.session ? { 'Mcp-Session-Id': st.session } : {}),
        ...(st.version ? { 'MCP-Protocol-Version': st.version } : {}),
      },
      body: JSON.stringify(body),
      signal: ctl?.signal,
    });
  } catch {
    throw new McpError('could not reach the server (network error or timeout)');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function httpError(status: number): McpError {
  if (status === 401 || status === 403) return new McpError('the server rejected the access token (unauthorized)');
  if (status === 404) return new McpError('the server URL was not found (404)');
  if (status === 405 || status === 415) return new McpError('this server does not support the MCP HTTP transport');
  return new McpError(`server error ${status}`);
}

let nextId = 1;

async function request(deps: McpDeps, conn: McpConn, st: RpcState, method: string, params?: unknown): Promise<any> {
  const id = nextId++;
  const res = await post(deps, conn, st, { jsonrpc: '2.0', id, method, ...(params !== undefined ? { params } : {}) });
  if (!res.ok) throw httpError(res.status);
  const sid = res.headers?.get?.('mcp-session-id');
  if (sid) st.session = sid;
  let text = '';
  try {
    text = await res.text();
  } catch {
    throw new McpError('could not read the server response');
  }
  if (text.length > MAX_RESPONSE_CHARS) throw new McpError('the server response is too large');
  const ctype = String(res.headers?.get?.('content-type') ?? '').toLowerCase();
  let msgs: unknown[];
  if (ctype.includes('text/event-stream')) msgs = parseSse(text);
  else {
    try {
      const j = JSON.parse(text);
      msgs = Array.isArray(j) ? j : [j];
    } catch {
      throw new McpError('the server did not answer with valid JSON (is this an MCP server URL?)');
    }
  }
  const mine = msgs.find((m: any) => m && typeof m === 'object' && m.id === id) as any;
  if (!mine) throw new McpError('the server sent no answer for the request');
  if (mine.error) throw new McpError(`server error: ${String(mine.error.message ?? 'unknown').slice(0, 200)}`);
  return mine.result;
}

async function notify(deps: McpDeps, conn: McpConn, st: RpcState, method: string): Promise<void> {
  try {
    await post(deps, conn, st, { jsonrpc: '2.0', method });
  } catch {
    /* الإشعار best-effort */
  }
}

export interface McpSession {
  serverName: string;
  listTools(): Promise<McpRemoteTool[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
}

// بيفتح جلسة: initialize ثم إشعار initialized
export async function connectMcp(deps: McpDeps, conn: McpConn): Promise<McpSession> {
  const st: RpcState = {};
  const init = await request(deps, conn, st, 'initialize', {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: 'PocketForge', version: '1.0.0' },
  });
  st.version = typeof init?.protocolVersion === 'string' ? init.protocolVersion : PROTOCOL;
  await notify(deps, conn, st, 'notifications/initialized');
  return {
    serverName: String(init?.serverInfo?.name ?? '').slice(0, 60),
    async listTools() {
      const all: McpRemoteTool[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const r = await request(deps, conn, st, 'tools/list', cursor ? { cursor } : {});
        for (const t of Array.isArray(r?.tools) ? r.tools : []) {
          if (t && typeof t.name === 'string' && t.name) {
            all.push({ name: t.name, description: typeof t.description === 'string' ? t.description : '', inputSchema: t.inputSchema });
          }
        }
        cursor = typeof r?.nextCursor === 'string' && r.nextCursor ? r.nextCursor : undefined;
        if (!cursor || all.length >= MAX_TOOLS_PER_SERVER) break;
      }
      return all.slice(0, MAX_TOOLS_PER_SERVER);
    },
    callTool: (name, args) => request(deps, conn, st, 'tools/call', { name, arguments: args }),
  };
}
