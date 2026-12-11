// relay/src/core.js
// منطق وسيط PocketForge (بحت: من غير Cloudflare) علشان يتختبر في Node.
// بيتكلم MCP (JSON-RPC فوق HTTP) مع التطبيق الخارجي، وبيعدّي استدعاءات الأدوات للتليفون.
export const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
export const CALL_TIMEOUT_MS = 90_000;
export const MAX_RESULT_CHARS = 100_000;
export const RATE_LIMIT = 30; // استدعاء أداة في الدقيقة لكل مفتاح

const clip = (t, n) => (t.length > n ? t.slice(0, n) + '…' : t);
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const text = (content, isError = false) => ({ content: [{ type: 'text', text: content }], ...(isError ? { isError: true } : {}) });

// ctx: { tools: () => Promise<Tool[]>, connected: () => boolean, callPhone: (name,args) => Promise<{content,isError}>, allow: () => boolean }
// بترجّع null للإشعارات (من غير رد)، وإلا كائن الرد.
export async function handleRpc(msg, ctx) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(msg?.id, -32600, 'Invalid Request');
  const { id, method, params } = msg;
  if (id === undefined || id === null) return null; // إشعار (notifications/initialized وغيره)
  switch (method) {
    case 'initialize': {
      const want = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '';
      return ok(id, {
        protocolVersion: SUPPORTED.includes(want) ? want : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'PocketForge', version: '1.0.0' },
      });
    }
    case 'ping':
      return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: await ctx.tools() });
    case 'tools/call': {
      const name = params?.name;
      if (typeof name !== 'string' || !name) return fail(id, -32602, 'Missing tool name');
      const args = params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
      const known = (await ctx.tools()).some((t) => t.name === name);
      if (!known) return fail(id, -32602, `Unknown tool: ${name}`);
      if (!ctx.connected()) return ok(id, text('PocketForge is not connected. Ask the user to open the app and turn on remote access, then try again.', true));
      if (!ctx.allow()) return ok(id, text('Too many requests. Wait a minute and try again.', true));
      try {
        const r = await ctx.callPhone(name, args);
        return ok(id, text(clip(String(r?.content ?? ''), MAX_RESULT_CHARS) || '(empty result)', r?.isError === true));
      } catch (e) {
        return ok(id, text(e?.message === 'timeout' ? 'The user did not answer on the phone in time (or the app lost connection).' : 'The phone disconnected before answering.', true));
      }
    }
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

// قايمة الأدوات الي التليفون بعتها: بنتأكد من الشكل وبنقصّ الأحجام
export function sanitizeTools(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const t of raw.slice(0, 80)) {
    if (!t || typeof t.name !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(t.name)) continue;
    const schema = t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : { type: 'object', properties: {} };
    out.push({ name: t.name, description: clip(String(t.description ?? ''), 1000), inputSchema: JSON.parse(JSON.stringify(schema).slice(0, 20000)) });
  }
  return out;
}

// حد معدّل بسيط: RATE_LIMIT استدعاء في آخر دقيقة
export function makeLimiter(now = () => Date.now()) {
  let hits = [];
  return () => {
    const t = now();
    hits = hits.filter((h) => t - h < 60_000);
    if (hits.length >= RATE_LIMIT) return false;
    hits.push(t);
    return true;
  };
}

// بيعمل "اتصال" بالتليفون: بيرسل طلب ويستنى النتيجة بنفس المعرّف (أو مهلة)
export function makePending(send, setTimer = setTimeout, clearTimer = clearTimeout) {
  const waiting = new Map();
  let next = 1;
  return {
    call(name, args) {
      const id = String(next++);
      return new Promise((resolve, reject) => {
        const timer = setTimer(() => {
          waiting.delete(id);
          reject(new Error('timeout'));
        }, CALL_TIMEOUT_MS);
        waiting.set(id, { resolve, reject, timer });
        try {
          send({ t: 'call', id, name, args });
        } catch {
          clearTimer(timer);
          waiting.delete(id);
          reject(new Error('disconnected'));
        }
      });
    },
    result(id, content, isError) {
      const w = waiting.get(String(id));
      if (!w) return false;
      clearTimer(w.timer);
      waiting.delete(String(id));
      w.resolve({ content, isError });
      return true;
    },
    failAll(reason = 'disconnected') {
      for (const [id, w] of waiting) {
        clearTimer(w.timer);
        w.reject(new Error(reason));
        waiting.delete(id);
      }
    },
    size: () => waiting.size,
  };
}
