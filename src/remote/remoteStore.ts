// src/remote/remoteStore.ts
// إعدادات الوصول عن بُعد: عنوان الوسيط (تخزين عادي) + مفتاحين سريين (SecureStore): aiKey في رابط MCP، و phoneKey لاتصال التليفون.
// التخزين وتوليد العشوائي بيتحقنوا علشان الاختبار.
export interface KV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
}
export interface SecretSlots {
  get(name: 'ai' | 'phone'): Promise<string>;
  set(name: 'ai' | 'phone', value: string): Promise<void>;
}
export type RandomBytes = (n: number) => Uint8Array;

export const REMOTE_URL_KEY = 'pf.remote.url.v1';
export const KEY_RE = /^[A-Za-z0-9_-]{32,128}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const KEY_LEN = 48;

export function generateKey(random: RandomBytes): string {
  const b = random(KEY_LEN);
  if (b.length < KEY_LEN) throw new Error('random');
  let s = '';
  for (let i = 0; i < KEY_LEN; i++) s += ALPHABET[b[i] & 63];
  return s;
}

// بيقبل "name.workers.dev" أو "https://name.workers.dev/..." وبيرجّع الأصل (https://host) أو null
export function normalizeWorkerUrl(input: string): string | null {
  let raw = input.trim();
  if (!raw) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'https://' + raw;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (/^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return null; // عناوين IP
  if (u.port && u.port !== '443') return null;
  return `https://${host}`;
}

export interface RemoteConfig {
  workerUrl: string;
  aiKey: string;
  phoneKey: string;
}
export function mcpUrl(c: RemoteConfig): string {
  return `${c.workerUrl}/mcp/${c.aiKey}`;
}
export function phoneWsUrl(c: RemoteConfig): string {
  return `wss://${c.workerUrl.slice('https://'.length)}/phone/${c.aiKey}?pk=${c.phoneKey}`;
}

export function createRemoteStore(kv: KV, secrets: SecretSlots, random: RandomBytes) {
  let workerUrl = '';
  let aiKey = '';
  let phoneKey = '';
  let loaded: Promise<void> | null = null;
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((f) => f());
  let snap: { workerUrl: string; hasKeys: boolean } = { workerUrl, hasKeys: false };
  const refreshSnap = () => {
    if (snap.workerUrl !== workerUrl || snap.hasKeys !== (KEY_RE.test(aiKey) && KEY_RE.test(phoneKey))) {
      snap = { workerUrl, hasKeys: KEY_RE.test(aiKey) && KEY_RE.test(phoneKey) };
    }
  };

  const load = (): Promise<void> => {
    loaded ??= (async () => {
      try {
        const u = await kv.getItem(REMOTE_URL_KEY);
        workerUrl = u ? normalizeWorkerUrl(u) ?? '' : '';
        aiKey = await secrets.get('ai');
        phoneKey = await secrets.get('phone');
      } catch {
        /* تخزين تالف: نبدأ فاضي */
      }
      refreshSnap();
      emit();
    })();
    return loaded;
  };

  return {
    load,
    subscribe(f: () => void): () => void {
      subs.add(f);
      return () => subs.delete(f);
    },
    get: () => snap,
    // بيرجّع الإعدادات الكاملة (وبيولّد المفاتيح لو مش موجودة) أو null لو العنوان مش متحدد
    async config(): Promise<RemoteConfig | null> {
      await load();
      if (!workerUrl) return null;
      if (!KEY_RE.test(aiKey) || !KEY_RE.test(phoneKey)) {
        aiKey = generateKey(random);
        phoneKey = generateKey(random);
        await secrets.set('ai', aiKey);
        await secrets.set('phone', phoneKey);
        refreshSnap();
        emit();
      }
      return { workerUrl, aiKey, phoneKey };
    },
    async setWorkerUrl(input: string): Promise<boolean> {
      await load();
      const n = normalizeWorkerUrl(input);
      if (!n) return false;
      workerUrl = n;
      await kv.setItem(REMOTE_URL_KEY, n);
      refreshSnap();
      emit();
      return true;
    },
    // مفاتيح جديدة: الرابط القديم بيبطّل شغل فورًا
    async regenerate(): Promise<void> {
      await load();
      aiKey = generateKey(random);
      phoneKey = generateKey(random);
      await secrets.set('ai', aiKey);
      await secrets.set('phone', phoneKey);
      refreshSnap();
      emit();
    },
  };
}
