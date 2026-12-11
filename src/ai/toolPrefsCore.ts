// src/ai/toolPrefsCore.ts
// تخزين أذونات الأدوات (منطق بحت: التخزين بيتحقن علشان يتختبر). المخزن بيتحمّل مرة وبيحفظ عند كل تغيير.
import { DEFAULT_PREFS, normalizePrefs, type Permission, type ToolCategory, type ToolPrefs } from './toolRegistry';

export interface KV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
}

export const TOOL_PREFS_KEY = 'pf.ai.toolprefs.v1';

export function createToolPrefsStore(kv: KV, key: string = TOOL_PREFS_KEY) {
  let prefs: ToolPrefs = { ...DEFAULT_PREFS };
  let dirty = false; // المستخدم غيّر قبل ما التحميل يخلص: متكتبش فوق تغييره
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((f) => f());
  return {
    get: (): ToolPrefs => prefs,
    async load(): Promise<void> {
      try {
        const raw = await kv.getItem(key);
        if (raw && !dirty) prefs = normalizePrefs(JSON.parse(raw));
      } catch {
        /* تالف أو مش متاح: الافتراضي */
      }
      emit();
    },
    set(category: ToolCategory, permission: Permission): void {
      dirty = true;
      prefs = normalizePrefs({ ...prefs, [category]: permission });
      emit();
      void Promise.resolve(kv.setItem(key, JSON.stringify(prefs))).catch(() => {});
    },
    subscribe(fn: () => void): () => void {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}
