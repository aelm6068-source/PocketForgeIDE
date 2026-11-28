// src/screens/editor/editorPrefs.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_EDITOR_PREFS, PREFS_KEY, parsePrefs, type EditorPrefs } from './editorPrefsCore';

export type { EditorPrefs };

export async function loadEditorPrefs(): Promise<EditorPrefs> {
  try {
    return parsePrefs(await AsyncStorage.getItem(PREFS_KEY));
  } catch {
    return { ...DEFAULT_EDITOR_PREFS };
  }
}

export async function saveEditorPrefs(p: EditorPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}
