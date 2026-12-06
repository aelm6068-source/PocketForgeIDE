// relay/src/index.js
// وسيط PocketForge على Cloudflare Workers + Durable Object.
//   POST /mcp/<aiKey>            : عنوان MCP الي بتحطه في تطبيق الذكاء الاصطناعي الخارجي (من غير تسجيل دخول، المفتاح في المسار)
//   GET  /phone/<aiKey>?pk=<..>  : اتصال WebSocket من تطبيق PocketForge على التليفون
// كل مفتاح ليه Durable Object خاص بيه. مفتاح التليفون (pk) بيتسجّل أول مرة وبعدها لازم يتطابق.
import { DurableObject } from 'cloudflare:workers';
import { handleRpc, makeLimiter, makePending, sanitizeTools } from './core.js';

const KEY_RE = /^[A-Za-z0-9_-]{32,128}$/;
const MAX_BODY = 1_000_000;
const JSON_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

async function sha256Hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/(mcp|phone)\/([^/]+)$/);
    if (!m) return new Response('PocketForge relay OK', { status: 200 });
    const [, role, key] = m;
    if (!KEY_RE.test(key)) return new Response('Not found', { status: 404 });
    const stub = env.RELAY.get(env.RELAY.idFromName(key));
    const headers = new Headers(request.headers);
    headers.set('x-role', role);
    return stub.fetch(new Request(request, { headers }));
  },
};

export class Relay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.allow = makeLimiter();
    this.pending = makePending((msg) => {
      const ws = this.ctx.getWebSockets()[0];
      if (!ws) throw new Error('no phone');
      ws.send(JSON.stringify(msg));
    });
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const role = request.headers.get('x-role');
    if (role === 'phone') return this.phone(request);
    return this.mcp(request);
  }

  async phone(request) {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const pk = new URL(request.url).searchParams.get('pk') ?? '';
    if (!KEY_RE.test(pk)) return new Response('Unauthorized', { status: 401 });
    const hash = await sha256Hex(pk);
    const saved = await this.ctx.storage.get('pkHash');
    if (!saved) await this.ctx.storage.put('pkHash', hash);
    else if (saved !== hash) return new Response('Unauthorized', { status: 401 });
    for (const old of this.ctx.getWebSockets()) {
      try {
        old.close(1000, 'replaced');
      } catch {
        /* already closed */
      }
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX_BODY) return;
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (msg?.t === 'hello') await this.ctx.storage.put('tools', sanitizeTools(msg.tools));
    else if (msg?.t === 'result') this.pending.result(msg.id, String(msg.content ?? ''), msg.isError === true);
  }

  async webSocketClose() {
    if (this.ctx.getWebSockets().length === 0) this.pending.failAll('disconnected');
  }

  async webSocketError() {
    if (this.ctx.getWebSockets().length === 0) this.pending.failAll('disconnected');
  }

  async mcp(request) {
    if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } });
    const body = await request.text();
    if (body.length > MAX_BODY) return new Response('Too large', { status: 413 });
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }), { status: 400, headers: JSON_HEADERS });
    }
    const ctx = {
      tools: async () => (await this.ctx.storage.get('tools')) ?? [],
      connected: () => this.ctx.getWebSockets().length > 0,
      callPhone: (name, args) => this.pending.call(name, args),
      allow: this.allow,
    };
    const batch = Array.isArray(parsed);
    const replies = [];
    for (const msg of batch ? parsed.slice(0, 20) : [parsed]) {
      const r = await handleRpc(msg, ctx);
      if (r) replies.push(r);
    }
    if (replies.length === 0) return new Response(null, { status: 202 });
    return new Response(JSON.stringify(batch ? replies : replies[0]), { status: 200, headers: JSON_HEADERS });
  }
}
