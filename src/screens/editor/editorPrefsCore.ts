// src/screens/editor/editorPrefsCore.ts
// تفضيلات المحرر الدائمة (بتفضل بعد قفل الملف أو التطبيق)

export interface EditorPrefs {
  wrap: boolean;
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = { wrap: false };
export const PREFS_KEY = 'pf.editor.prefs.v1';

export function parsePrefs(raw: string | null): EditorPrefs {
  if (!raw) return { ...DEFAULT_EDITOR_PREFS };
  try {
    const o = JSON.parse(raw);
    return { wrap: o && o.wrap === true };
  } catch {
    return { ...DEFAULT_EDITOR_PREFS };
  }
}

