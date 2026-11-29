// src/screens/editor/editorPrefsCore.ts
export type EditorKeyboardPref = 'custom' | 'native';

export interface EditorPrefs {
  wrap: boolean;
  // custom = كيبورد البرمجة الخاص بالتطبيق، native = كيبورد الموبايل + شريط رموز فوقه
  keyboard: EditorKeyboardPref;
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = { wrap: false, keyboard: 'custom' };
export const PREFS_KEY = 'pf.editor.prefs.v1';

export function parsePrefs(raw: string | null): EditorPrefs {
  if (!raw) return { ...DEFAULT_EDITOR_PREFS };
  try {
    const o = JSON.parse(raw);
    return {
      wrap: !!o && o.wrap === true,
      keyboard: !!o && o.keyboard === 'native' ? 'native' : 'custom',
    };
  } catch {
    return { ...DEFAULT_EDITOR_PREFS };
  }
}
