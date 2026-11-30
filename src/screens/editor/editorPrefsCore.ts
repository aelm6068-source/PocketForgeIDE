// src/screens/editor/editorPrefsCore.ts
export type EditorKeyboardPref = 'custom' | 'native';

export interface EditorPrefs {
  wrap: boolean;
  // custom = كيبورد البرمجة الخاص بالتطبيق، native = كيبورد الموبايل + شريط رموز فوقه
  keyboard: EditorKeyboardPref;
  fontSize: number;
}

export const MIN_FONT = 11;
export const MAX_FONT = 24;
export const DEFAULT_FONT = 14;
export const clampFont = (n: unknown): number => {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return DEFAULT_FONT;
  return Math.max(MIN_FONT, Math.min(MAX_FONT, v));
};

export const DEFAULT_EDITOR_PREFS: EditorPrefs = { wrap: false, keyboard: 'custom', fontSize: DEFAULT_FONT };
export const PREFS_KEY = 'pf.editor.prefs.v1';

export function parsePrefs(raw: string | null): EditorPrefs {
  if (!raw) return { ...DEFAULT_EDITOR_PREFS };
  try {
    const o = JSON.parse(raw);
    return {
      wrap: !!o && o.wrap === true,
      keyboard: !!o && o.keyboard === 'native' ? 'native' : 'custom',
      fontSize: clampFont(o && o.fontSize === undefined ? DEFAULT_FONT : o?.fontSize),
    };
  } catch {
    return { ...DEFAULT_EDITOR_PREFS };
  }
}
