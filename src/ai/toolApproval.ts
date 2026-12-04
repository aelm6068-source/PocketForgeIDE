// src/ai/toolApproval.ts
// غلاف بيطبّق الأذونات على تنفيذ الأدوات: تصنيف مقفول => رفض، أداة محتاجة موافقة => بنسأل المستخدم.
// الرفض بيرجع كنتيجة isError علشان الموديل يشوفه ويكمل من غير ما يكرر الطلب.
import type { ToolPrefs, ToolSpec } from './toolRegistry';
import { needsApproval } from './toolRegistry';
import type { ToolCall, ToolResult } from './toolTypes';

export type Confirm = (spec: ToolSpec, call: ToolCall) => Promise<boolean>;

function refuse(call: ToolCall, content: string): ToolResult {
  return { callId: call.id, name: call.name, native: call.native, isError: true, content };
}

export function withApproval(
  exec: (c: ToolCall) => Promise<ToolResult>,
  specs: Map<string, ToolSpec>,
  getPrefs: () => ToolPrefs,
  confirm: Confirm,
) {
  return async (call: ToolCall): Promise<ToolResult> => {
    const spec = specs.get(call.name);
    if (!spec) return exec(call); // أداة مش معروفة: المنفّذ هو الي بيرد "unknown tool"
    const prefs = getPrefs();
    if (prefs[spec.category] === 'off') return refuse(call, `the "${spec.category}" tools are turned off by the user`);
    if (needsApproval(spec, prefs, call.args)) {
      let ok = false;
      try {
        ok = await confirm(spec, call);
      } catch {
        ok = false;
      }
      if (!ok) return refuse(call, 'the user declined this tool call. Do not retry it. Continue without it, or ask the user what they prefer.');
    }
    return exec(call);
  };
}
