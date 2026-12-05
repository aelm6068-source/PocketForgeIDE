// src/ai/mcpStore.ts
// سيرفرات MCP المضافة: القايمة (واسم وعنوان وأدوات مخزّنة) في التخزين العادي، والتوكن في SecureStore.
// منطق بحت: التخزين بيتحقن. المخزن بيتحمّل مرة، وبيحفظ عند كل تغيير.
import type { McpToolInfo } from './mcpTools';

export interface KV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
}
export interface Secrets {
  get(id: string): Promise<string>;
  set(id: string, token: string): Promise<void>;
  del(id: string): Promise<void>;
}
export interface McpServer {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  hasToken: boolean;
  tools: McpToolInfo[];
  refreshedAt?: number;
  error?: string;
}

export const MCP_SERVERS_KEY = 'pf.ai.mcpservers.v1';
export const MAX_SERVERS = 8;

function normalize(raw: unknown): McpServer[] {
  if (!Array.isArray(raw)) return [];
  const out: McpServer[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, any>;
    if (typeof o.id !== 'string' || typeof o.name !== 'string' || typeof o.url !== 'string') continue;
    const tools: McpToolInfo[] = Array.isArray(o.tools)
      ? o.tools.filter((t: any) => t && typeof t.name === 'string').map((t: any) => ({ name: t.name, description: String(t.description ?? ''), inputSchema: t.inputSchema }))
      : [];
    out.push({
      id: o.id,
      name: o.name.slice(0, 40),
      url: o.url,
      enabled: o.enabled !== false,
      hasToken: o.hasToken === true,
      tools,
      refreshedAt: typeof o.refreshedAt === 'number' ? o.refreshedAt : undefined,
      error: typeof o.error === 'string' ? o.error : undefined,
    });
    if (out.length >= MAX_SERVERS) break;
  }
  return out;
}

export function createMcpStore(kv: KV, secrets: Secrets, key: string = MCP_SERVERS_KEY) {
  let servers: McpServer[] = [];
  let dirty = false;
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((f) => f());
  const persist = () => {
    dirty = true;
    emit();
    void Promise.resolve(kv.setItem(key, JSON.stringify(servers))).catch(() => {});
  };
  return {
    get: (): McpServer[] => servers,
    async load(): Promise<void> {
      try {
        const raw = await kv.getItem(key);
        if (raw && !dirty) servers = normalize(JSON.parse(raw));
      } catch {
        /* تالف: قايمة فاضية */
      }
      emit();
    },
    subscribe(fn: () => void): () => void {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    async add(input: { name: string; url: string; token?: string; tools: McpToolInfo[] }): Promise<McpServer | null> {
      if (servers.length >= MAX_SERVERS) return null;
      const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      const token = (input.token ?? '').trim();
      if (token) await secrets.set(id, token);
      const s: McpServer = { id, name: input.name.trim().slice(0, 40) || 'MCP', url: input.url, enabled: true, hasToken: !!token, tools: input.tools, refreshedAt: Date.now() };
      servers = [...servers, s];
      persist();
      return s;
    },
    async remove(id: string): Promise<void> {
      servers = servers.filter((s) => s.id !== id);
      persist();
      try {
        await secrets.del(id);
      } catch {
        /* best effort */
      }
    },
    setEnabled(id: string, enabled: boolean): void {
      servers = servers.map((s) => (s.id === id ? { ...s, enabled } : s));
      persist();
    },
    setTools(id: string, tools: McpToolInfo[]): void {
      servers = servers.map((s) => (s.id === id ? { ...s, tools, refreshedAt: Date.now(), error: undefined } : s));
      persist();
    },
    setError(id: string, error: string): void {
      servers = servers.map((s) => (s.id === id ? { ...s, error: error.slice(0, 200) } : s));
      persist();
    },
    getToken: async (id: string): Promise<string> => {
      try {
        return await secrets.get(id);
      } catch {
        return '';
      }
    },
  };
}
export type McpStore = ReturnType<typeof createMcpStore>;
