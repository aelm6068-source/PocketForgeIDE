// src/remote/relayClient.ts
// عميل الوسيط (جانب التليفون): بيفتح WebSocket على /phone/<aiKey>، بيبعت قايمة الأدوات (hello)، وبينفّذ استدعاءات الأدوات
// الي جاية من التطبيق الخارجي (call) ويرجّع النتيجة (result). منطق بحت: الـ WebSocket والمؤقتات بيتحقنوا علشان يتختبر.
// البروتوكول مطابق لـ relay/src/index.js: ping/pong نصي، {t:'hello',tools}، {t:'call',id,name,args}، {t:'result',id,content,isError}.

export type RelayStatus = 'off' | 'connecting' | 'on' | 'error';
export type RelayErrorKind = 'replaced' | 'unreachable' | 'bad_url';

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}
export interface CallOutcome {
  content: string;
  isError: boolean;
}
export interface WsLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
}
export interface RelayDeps {
  wsFactory: (url: string) => WsLike;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (h: unknown) => void;
  now: () => number;
}
export interface RelayOptions {
  url: string; // wss://.../phone/<aiKey>?pk=<phoneKey>
  getTools: () => McpTool[];
  onCall: (name: string, args: Record<string, unknown>) => Promise<CallOutcome>;
  onStatus: (status: RelayStatus, error?: RelayErrorKind) => void;
  pingMs?: number;
  backoffMs?: number[];
  maxFailures?: number; // محاولات فاشلة متتالية من غير ولا اتصال ناجح قبل ما نوقف
}

export const MAX_RESULT_CHARS = 90_000;
const clip = (t: string): string => (t.length > MAX_RESULT_CHARS ? t.slice(0, MAX_RESULT_CHARS) + '\n… [truncated]' : t);

export function createRelayClient(deps: RelayDeps, opts: RelayOptions) {
  const pingMs = opts.pingMs ?? 25_000;
  const backoff = opts.backoffMs ?? [1000, 2000, 4000, 8000, 15000, 30000];
  const maxFailures = opts.maxFailures ?? 6;
  let ws: WsLike | null = null;
  let stopped = true;
  let failures = 0;
  let pingTimer: unknown = null;
  let retryTimer: unknown = null;
  let lastSeen = 0;
  let queue: Promise<void> = Promise.resolve();

  const send = (obj: unknown): void => {
    try {
      ws?.send(JSON.stringify(obj));
    } catch {
      /* الاتصال اتقفل: الإعادة هتتولاها onclose */
    }
  };
  const sendHello = (): void => send({ t: 'hello', tools: opts.getTools() });
  const clearTimers = (): void => {
    if (pingTimer !== null) deps.clearTimer(pingTimer);
    if (retryTimer !== null) deps.clearTimer(retryTimer);
    pingTimer = retryTimer = null;
  };

  const handleCall = (id: unknown, name: unknown, args: unknown): void => {
    if (typeof id !== 'string' || typeof name !== 'string') return;
    const a = args && typeof args === 'object' && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
    // استدعاء واحد في المرة: الطرفية ليها حالة (cd) ونوافذ الموافقة مينفعش تتكدّس
    queue = queue.then(async () => {
      let out: CallOutcome;
      try {
        out = await opts.onCall(name, a);
      } catch (e) {
        out = { content: String((e as Error)?.message || e), isError: true };
      }
      send({ t: 'result', id, content: clip(String(out.content ?? '')), isError: out.isError === true });
    });
  };

  const connect = (): void => {
    if (stopped) return;
    opts.onStatus('connecting');
    let sock: WsLike;
    try {
      sock = deps.wsFactory(opts.url);
    } catch {
      opts.onStatus('error', 'bad_url');
      stopped = true;
      return;
    }
    ws = sock;
    let opened = false;
    sock.onopen = () => {
      if (ws !== sock) return;
      opened = true;
      failures = 0;
      lastSeen = deps.now();
      sendHello();
      opts.onStatus('on');
      const tick = (): void => {
        if (ws !== sock) return;
        if (deps.now() - lastSeen > pingMs * 2.8) {
          try {
            sock.close(4000, 'stale');
          } catch {
            /* ignore */
          }
          return;
        }
        try {
          sock.send('ping');
        } catch {
          /* ignore */
        }
        pingTimer = deps.setTimer(tick, pingMs);
      };
      pingTimer = deps.setTimer(tick, pingMs);
    };
    sock.onmessage = (ev) => {
      if (ws !== sock) return;
      lastSeen = deps.now();
      if (typeof ev.data !== 'string' || ev.data === 'pong') return;
      let msg: any;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg?.t === 'call') handleCall(msg.id, msg.name, msg.args);
    };
    const closed = (code?: number, reason?: string): void => {
      if (ws !== sock) return;
      ws = null;
      clearTimers();
      if (stopped) return;
      if (code === 1000 && reason === 'replaced') {
        stopped = true;
        opts.onStatus('error', 'replaced');
        return;
      }
      if (!opened) failures++;
      if (failures >= maxFailures) {
        stopped = true;
        opts.onStatus('error', 'unreachable');
        return;
      }
      opts.onStatus('connecting');
      const wait = backoff[Math.min(Math.max(failures - 1, 0), backoff.length - 1)] ?? 1000;
      retryTimer = deps.setTimer(connect, opened ? 1000 : wait);
    };
    sock.onclose = (ev) => closed(ev?.code, ev?.reason);
    sock.onerror = () => {
      /* onclose بيجي بعده دايمًا */
    };
  };

  return {
    start(): void {
      if (!stopped) return;
      stopped = false;
      failures = 0;
      connect();
    },
    stop(): void {
      stopped = true;
      clearTimers();
      const s = ws;
      ws = null;
      try {
        s?.close(1000, 'bye');
      } catch {
        /* ignore */
      }
      opts.onStatus('off');
    },
    // بعد تغيير الأذونات: نبعت القايمة الجديدة من غير ما نقطع الاتصال
    resendTools(): void {
      if (ws && !stopped) sendHello();
    },
    isRunning: (): boolean => !stopped,
  };
}
