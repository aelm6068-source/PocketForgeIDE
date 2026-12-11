// src/remote/remoteTools.ts
// الأدوات الي بتتعرض للتطبيق الخارجي: ملفات (قراءة)، طرفية، أيقونات، مكتبات، GitHub. من غير سيرفرات MCP التانية (علشان مفيش سلسلة)
// ومن غير تصنيف "ai". نفس نظام الأذونات: التصنيف المقفول مش بيتعرض أصلًا، والكتابة بتسأل المستخدم على التليفون.
import type { Confirm } from '../ai/toolApproval';
import { withApproval } from '../ai/toolApproval';
import type { ToolCategory, ToolPrefs, ToolSpec } from '../ai/toolRegistry';
import { selectTools } from '../ai/toolRegistry';
import type { ToolCall, ToolDef, ToolResult } from '../ai/toolTypes';
import type { CallOutcome, McpTool } from './relayClient';

export const REMOTE_CATEGORIES: ReadonlySet<ToolCategory> = new Set<ToolCategory>(['files', 'terminal', 'icons', 'libs', 'connectors']);

// الأدوات المسموح تتعرض (قبل تطبيق الأذونات): تصنيف مسموح، وأداة متقدمة مش MCP، وأدوات الملفات للقراءة بس (الكتابة بتروح للطرفية)
export function remoteSpecs(all: ToolSpec[]): ToolSpec[] {
  const seen = new Set<string>();
  return all.filter((s) => {
    if (!REMOTE_CATEGORIES.has(s.category)) return false;
    if (s.def.name.startsWith('mcp_')) return false;
    if (s.category === 'files' && (s.access !== 'read' || s.staged)) return false;
    if (seen.has(s.def.name)) return false;
    seen.add(s.def.name);
    return true;
  });
}

export function toInputSchema(def: ToolDef): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [k, p] of Object.entries(def.params)) properties[k] = { type: p.type, description: p.description };
  const schema: Record<string, unknown> = { type: 'object', properties };
  const required = def.required.filter((r) => r in def.params);
  if (required.length) schema.required = required;
  return schema;
}

export function toMcpTools(specs: ToolSpec[], prefs: ToolPrefs): McpTool[] {
  return selectTools(specs, prefs).map((s) => ({ name: s.def.name, description: s.def.description, inputSchema: toInputSchema(s.def) }));
}

const asRecord = (a: unknown): Record<string, unknown> => (a && typeof a === 'object' && !Array.isArray(a) ? (a as Record<string, unknown>) : {});

// المنفّذ: أي استدعاء من بره بيعدّي على الأذونات (withApproval) قبل التنفيذ الفعلي
export function createRemoteDispatcher(deps: {
  specs: ToolSpec[]; // نتيجة remoteSpecs
  getPrefs: () => ToolPrefs;
  confirm: Confirm;
  exec: (call: ToolCall) => Promise<ToolResult>;
}) {
  const map = new Map(deps.specs.map((s) => [s.def.name, s]));
  const guarded = withApproval(deps.exec, map, deps.getPrefs, deps.confirm);
  let seq = 0;
  return async (name: string, args: Record<string, unknown>): Promise<CallOutcome> => {
    if (!map.has(name)) return { content: `unknown tool: ${name}`, isError: true };
    const call: ToolCall = { id: `remote-${++seq}`, name, args: asRecord(args) };
    const r = await guarded(call);
    return { content: r.content, isError: r.isError === true };
  };
}
