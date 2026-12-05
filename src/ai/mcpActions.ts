// src/ai/mcpActions.ts
// عمليات MCP فوق المخزن: إضافة سيرفر بعد اختباره، تحديث الأدوات، وتنفيذ استدعاء أداة. الشبكة بتتحقن.
import { connectMcp, McpError, validateMcpUrl, type McpDeps } from './mcpClient';
import type { McpStore } from './mcpStore';
import { buildMcpTools, convertArgs, formatMcpResult } from './mcpTools';
import type { ToolCall, ToolResult } from './toolTypes';

export type AddResult = { ok: true; tools: number } | { ok: false; error: string };

const msg = (e: unknown): string => (e instanceof McpError ? e.message : String((e as Error)?.message || e).slice(0, 200));

// بيجرّب الاتصال الأول، ولو نجح بيحفظ السيرفر (والتوكن في SecureStore)
export async function addMcpServer(store: McpStore, deps: McpDeps, input: { name: string; url: string; token?: string }): Promise<AddResult> {
  const v = validateMcpUrl(input.url);
  if (!v.ok) return { ok: false, error: v.reason };
  if (store.get().some((s) => s.url === v.url)) return { ok: false, error: 'duplicate' };
  try {
    const session = await connectMcp(deps, { url: v.url, token: input.token?.trim() || undefined });
    const tools = await session.listTools();
    const name = input.name.trim() || session.serverName || new URL(v.url).hostname;
    const saved = await store.add({ name, url: v.url, token: input.token, tools });
    if (!saved) return { ok: false, error: 'limit' };
    return { ok: true, tools: tools.length };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}

export async function refreshMcpServer(store: McpStore, deps: McpDeps, id: string): Promise<AddResult> {
  const s = store.get().find((x) => x.id === id);
  if (!s) return { ok: false, error: 'missing' };
  try {
    const session = await connectMcp(deps, { url: s.url, token: (await store.getToken(id)) || undefined });
    const tools = await session.listTools();
    store.setTools(id, tools);
    return { ok: true, tools: tools.length };
  } catch (e) {
    store.setError(id, msg(e));
    return { ok: false, error: msg(e) };
  }
}

export async function executeMcpTool(call: ToolCall, store: McpStore, deps: McpDeps): Promise<ToolResult> {
  const base = { callId: call.id, name: call.name, native: call.native };
  if (call.argsError) return { ...base, content: `invalid arguments: ${call.argsError}`, isError: true };
  const entry = buildMcpTools(store.get()).index.get(call.name);
  if (!entry) return { ...base, content: 'this MCP tool is no longer available (the server was removed, disabled or changed)', isError: true };
  const conv = convertArgs(entry.kinds, call.args);
  if (!conv.ok) return { ...base, content: conv.error, isError: true };
  const server = store.get().find((s) => s.id === entry.serverId);
  if (!server) return { ...base, content: 'MCP server not found', isError: true };
  try {
    const session = await connectMcp(deps, { url: server.url, token: (await store.getToken(server.id)) || undefined });
    const raw = await session.callTool(entry.tool, conv.args);
    const r = formatMcpResult(entry.serverName, raw);
    return { ...base, content: r.content, isError: r.isError || undefined };
  } catch (e) {
    return { ...base, content: msg(e), isError: true };
  }
}
