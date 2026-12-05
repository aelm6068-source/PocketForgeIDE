// src/ai/toolPrefs.ts
// المخزن الوحيد لأذونات الأدوات في التطبيق + hook للواجهة. useAiChat بيقرا toolPrefsStore.get() وقت الإرسال.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { createToolPrefsStore } from './toolPrefsCore';
import type { ToolPrefs } from './toolRegistry';

export const toolPrefsStore = createToolPrefsStore(AsyncStorage);
void toolPrefsStore.load();

export function useToolPrefs(): ToolPrefs {
  return useSyncExternalStore(toolPrefsStore.subscribe, toolPrefsStore.get, toolPrefsStore.get);
}
