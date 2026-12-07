// src/remote/remoteService.ts
// خدمة الوصول عن بُعد: جلسة واحدة نشطة مربوطة بمشروع. بتبني المنفّذ (بالأذونات) وعميل الوسيط، وبتعرض الحالة للواجهة.
// منطق بحت (الاعتمادات بتتحقن).
import type { Confirm } from '../ai/toolApproval';
import type { ToolPrefs, ToolSpec } from '../ai/toolRegistry';
import type { ToolCall, ToolResult } from '../ai/toolTypes';
import { createRelayClient, type RelayDeps, type RelayErrorKind, type RelayStatus } from './relayClient';
import { createRemoteDispatcher, remoteSpecs, toMcpTools } from './remoteTools';
import { phoneWsUrl, type RemoteConfig } from './remoteStore';

export interface RemoteState {
  status: RelayStatus;
  error?: RelayErrorKind;
  projectId?: string;
}
export interface SessionDeps {
  specs: ToolSpec[]; // كل الأدوات المرشّحة (بتتفلتر بـ remoteSpecs)
  exec: (call: ToolCall) => Promise<ToolResult>;
}
export interface ServiceDeps {
  getConfig: () => Promise<RemoteConfig | null>;
  getPrefs: () => ToolPrefs;
  confirm: Confirm;
  relay: RelayDeps;
  makeSession: (projectId: string) => SessionDeps;
}

export function createRemoteService(d: ServiceDeps) {
  let state: RemoteState = { status: 'off' };
  let client: ReturnType<typeof createRelayClient> | null = null;
  const subs = new Set<() => void>();
  const set = (next: RemoteState) => {
    if (next.status === state.status && next.error === state.error && next.projectId === state.projectId) return;
    state = next;
    subs.forEach((f) => f());
  };

  const disconnect = (): void => {
    const c = client;
    client = null;
    c?.stop();
    set({ status: 'off' });
  };

  return {
    subscribe(f: () => void): () => void {
      subs.add(f);
      return () => subs.delete(f);
    },
    get: (): RemoteState => state,
    disconnect,
    async connect(projectId: string): Promise<'ok' | 'no_url' | 'no_keys'> {
      disconnect();
      let cfg: RemoteConfig | null;
      try {
        cfg = await d.getConfig();
      } catch {
        return 'no_keys';
      }
      if (!cfg) return 'no_url';
      const session = d.makeSession(projectId);
      const specs = remoteSpecs(session.specs);
      const dispatch = createRemoteDispatcher({ specs, getPrefs: d.getPrefs, confirm: d.confirm, exec: session.exec });
      const c = createRelayClient(d.relay, {
        url: phoneWsUrl(cfg),
        getTools: () => toMcpTools(specs, d.getPrefs()),
        onCall: dispatch,
        onStatus: (status, error) => {
          if (client !== c) return;
          set({ status, error, projectId });
        },
      });
      client = c;
      set({ status: 'connecting', projectId });
      c.start();
      return 'ok';
    },
    // بعد تغيير الأذونات
    resendTools(): void {
      client?.resendTools();
    },
  };
}
