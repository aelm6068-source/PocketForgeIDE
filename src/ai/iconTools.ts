// src/ai/iconTools.ts
// أدوات الأيقونات للذكاء الاصطناعي (تصنيف icons): بحث في أسماء @expo/vector-icons وبناء سطر الاستيراد والكود.
// قراءة فقط وأوفلاين (الأسماء موجودة جوه التطبيق). قايمة الأسماء بتتحقن علشان تتختبر.
import { filterIcons, ICON_SETS, importLine, jsxSnippet, type IconSetId } from '../icons/iconMeta';
import type { ToolSpec } from './toolRegistry';
import type { ToolCall, ToolDef, ToolResult } from './toolTypes';

export interface IconDeps {
  namesOf: (set: IconSetId) => string[];
}

const SET_IDS = ICON_SETS.map((s) => s.id).join(', ');
export const MAX_PER_SET = 25;
export const MAX_TOTAL = 60;

export const ICON_TOOLS: ToolDef[] = [
  {
    name: 'icons_search',
    description: `Search icon names in @expo/vector-icons (already bundled in the app, no download). Sets: ${SET_IDS}. Without "set" all sets are searched. Several words must all appear in the name.`,
    params: {
      query: { type: 'string', description: 'Words to look for in the icon name, for example "arrow left".' },
      set: { type: 'string', description: `Optional icon set: ${SET_IDS}.` },
    },
    required: ['query'],
  },
  {
    name: 'icons_snippet',
    description: 'Get the import line and the JSX for one icon. Checks that the icon name really exists in the set.',
    params: {
      set: { type: 'string', description: `Icon set: ${SET_IDS}.` },
      name: { type: 'string', description: 'Exact icon name.' },
      size: { type: 'number', description: 'Optional size in px (default 24).' },
      color: { type: 'string', description: 'Optional color, for example "#FFFFFF" (default white).' },
    },
    required: ['set', 'name'],
  },
];

export const ICON_SPECS: ToolSpec[] = ICON_TOOLS.map((def) => ({ def, category: 'icons', access: 'read' }));
export const ICON_TOOL_NAMES: ReadonlySet<string> = new Set(ICON_TOOLS.map((t) => t.name));

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
function setOf(v: unknown): IconSetId | null | undefined {
  const raw = str(v);
  if (!raw) return undefined;
  const hit = ICON_SETS.find((s) => s.id.toLowerCase() === raw.toLowerCase());
  return hit ? hit.id : null;
}

export async function executeIconTool(call: ToolCall, deps: IconDeps): Promise<ToolResult> {
  const base = { callId: call.id, name: call.name, native: call.native };
  const err = (content: string): ToolResult => ({ ...base, content, isError: true });
  if (call.argsError) return err(`invalid arguments: ${call.argsError}`);
  const a = call.args;
  if (call.name === 'icons_search') {
    const query = str(a.query);
    if (!query) return err('missing "query"');
    const one = setOf(a.set);
    if (one === null) return err(`unknown set. Use one of: ${SET_IDS}`);
    const sets = one ? [one] : ICON_SETS.map((s) => s.id);
    const lines: string[] = [];
    let total = 0;
    for (const s of sets) {
      const found = filterIcons(deps.namesOf(s), query);
      if (!found.length) continue;
      const shown = found.slice(0, Math.min(MAX_PER_SET, MAX_TOTAL - total));
      if (!shown.length) break;
      total += shown.length;
      lines.push(`${s} (${found.length} match${found.length === 1 ? '' : 'es'}${found.length > shown.length ? `, showing ${shown.length}` : ''}): ${shown.join(', ')}`);
    }
    return { ...base, content: lines.length ? lines.join('\n') : `No icons match "${query}".` };
  }
  if (call.name === 'icons_snippet') {
    const set = setOf(a.set);
    if (!set) return err(`missing or unknown "set". Use one of: ${SET_IDS}`);
    const name = str(a.name);
    if (!name) return err('missing "name"');
    const names = deps.namesOf(set);
    if (!names.includes(name)) {
      const near = filterIcons(names, name.replace(/[-_]+/g, ' ')).slice(0, 8);
      return err(`"${name}" is not an icon in ${set}.${near.length ? ` Similar: ${near.join(', ')}` : ''}`);
    }
    const size = typeof a.size === 'number' && a.size > 0 && a.size <= 512 ? Math.round(a.size) : 24;
    const color = /^#[0-9a-fA-F]{3,8}$/.test(str(a.color)) ? str(a.color) : undefined;
    const jsx = jsxSnippet(set, name, size);
    return { ...base, content: `${importLine(set)}\n${color ? jsx.replace('#FFFFFF', color) : jsx}` };
  }
  return err(`unknown tool: ${call.name}`);
}
