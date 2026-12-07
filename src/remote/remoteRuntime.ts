// src/remote/remoteRuntime.ts
// ربط الوصول عن بُعد بالتطبيق الحقيقي: التخزين، العشوائي، WebSocket، ومنفّذات الأدوات الفعلية. + hooks للواجهة.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { Alert } from 'react-native';
import { useSyncExternalStore } from 'react';
import { executeConnector } from '../ai/connectors';
import { GITHUB_SPECS } from '../ai/githubTools';
import { executeExtra, EXTRA_SPECS, isExtraTool } from '../ai/extraRuntime';
import { listProjectEntries } from '../ai/projectContext';
import { createTerminalRunner } from '../ai/terminalRunner';
import { executeTerminal, TERMINAL_SPECS } from '../ai/terminalTool';
import { READ_SPECS } from '../ai/toolSpecs';
import { executeTool, withBudget } from '../ai/tools';
import { toolPrefsStore } from '../ai/toolPrefs';
import type { ToolSpec } from '../ai/toolRegistry';
import type { ToolCall } from '../ai/toolTypes';
import { translate } from '../i18n/translate';
import { loadFileContent, loadProjectFiles } from '../utils/projectStorage';
import { createRemoteService } from './remoteService';
import { createRemoteStore, type RandomBytes } from './remoteStore';

const SLOT_NAMES = { ai: 'pocketforge_remote_ai_key', phone: 'pocketforge_remote_phone_key' } as const;

// عشوائي آمن من expo-crypto؛ لا نستخدم Math.random.
const randomBytes: RandomBytes = (n) => Crypto.getRandomBytes(n);

export const remoteStore = createRemoteStore(
  AsyncStorage,
  {
    get: async (name) => (await SecureStore.getItemAsync(SLOT_NAMES[name])) ?? '',
    set: (name, value) => SecureStore.setItemAsync(SLOT_NAMES[name], value),
  },
  randomBytes,
);
void remoteStore.load();

const MAX_SHOWN = 800;
const MAX_ARGS_SHOWN = 1200;
function describe(call: ToolCall): string {
  if (call.name === 'run_command' && typeof call.args.command === 'string') {
    const c = call.args.command;
    return c.length > MAX_SHOWN ? c.slice(0, MAX_SHOWN) + '…' : c;
  }
  let s = '';
  try {
    s = JSON.stringify(call.args);
  } catch {
    s = '';
  }
  return s.length > MAX_ARGS_SHOWN ? s.slice(0, MAX_ARGS_SHOWN) + '…' : s;
}

// نافذة موافقة مخصوصة لطلبات التطبيق الخارجي. الإغلاق من غير اختيار = رفض.
function confirmRemote(_spec: ToolSpec, call: ToolCall): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const arg = describe(call);
    Alert.alert(
      translate('remote_confirm_title'),
      `${call.name}${arg ? `\n${arg}` : ''}`,
      [
        { text: translate('remote_confirm_no'), style: 'cancel', onPress: () => resolve(false) },
        { text: translate('remote_confirm_yes'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

const ALL_SPECS: ToolSpec[] = [...READ_SPECS, ...TERMINAL_SPECS, ...EXTRA_SPECS, ...GITHUB_SPECS];
const GITHUB_NAMES = new Set(GITHUB_SPECS.map((s) => s.def.name));

export const remoteService = createRemoteService({
  getConfig: () => remoteStore.config(),
  getPrefs: () => toolPrefsStore.get(),
  confirm: confirmRemote,
  relay: {
    wsFactory: (url) => new WebSocket(url) as never,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
  },
  makeSession: (projectId) => {
    const runner = createTerminalRunner(projectId); // بيحتفظ بالمجلد الحالي طول الجلسة
    const read = async (c: ToolCall) => {
      const files = (await loadProjectFiles(projectId)) ?? [];
      return executeTool(c, { entries: listProjectEntries(files), read: (id: string) => loadFileContent(projectId, id) });
    };
    // ميزانية الإخراج بتتحسب لكل استدعاء لوحده (مفيش حلقة)
    const exec = (c: ToolCall) => {
      if (c.name === 'run_command') return executeTerminal(c, runner);
      if (isExtraTool(c.name)) return executeExtra(c, projectId);
      if (GITHUB_NAMES.has(c.name)) return executeConnector(c);
      return withBudget(read)(c);
    };
    return { specs: ALL_SPECS, exec };
  },
});

// لما المستخدم يغيّر الأذونات والوصول شغّال، القايمة الجديدة تتبعت
toolPrefsStore.subscribe(() => remoteService.resendTools());

export function useRemoteState() {
  return useSyncExternalStore(remoteService.subscribe, remoteService.get, remoteService.get);
}
export function useRemoteConfigInfo() {
  return useSyncExternalStore(remoteStore.subscribe, remoteStore.get, remoteStore.get);
}
