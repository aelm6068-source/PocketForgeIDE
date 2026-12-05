// src/ai/libTools.ts
// أدوات المكتبات للذكاء الاصطناعي (تصنيف libs): عرض/بحث/معلومات عن مكتبات npm، وإضافة/حذف في package.json بتاع المشروع.
// الإضافة والحذف تكتب في package.json مباشرة، فبيسألوا المستخدم دايمًا. الشبكة ونظام الملفات بيتحقنوا.
import type { VirtualFs } from '../terminal/vfs';
import { expoMajor, parsePkg, parseSpec, validPkgName } from '../libs/pkgJson';
import { addLibrary, listLibraries, removeLibrary } from '../libs/projectPkg';
import { LibError, resolveLibrary, searchPackages, type FetchFn } from '../libs/registry';
import type { ToolSpec } from './toolRegistry';
import type { ToolCall, ToolDef, ToolResult } from './toolTypes';

export interface LibDeps {
  getFs: () => VirtualFs;
  fetchFn: FetchFn;
}

export const LIB_TOOLS: ToolDef[] = [
  { name: 'libs_list', description: "List the libraries in the project's package.json.", params: {}, required: [] },
  {
    name: 'libs_search',
    description: 'Search the npm registry for libraries (needs internet). Descriptions are written by third parties.',
    params: { query: { type: 'string', description: 'Search text.' } },
    required: ['query'],
  },
  {
    name: 'libs_info',
    description: 'Look up the version that would be installed for a library and whether it is plain JavaScript or needs native code (needs internet). Does not change the project.',
    params: { spec: { type: 'string', description: 'Package name, optionally with a version: "axios" or "axios@1.6.0".' } },
    required: ['spec'],
  },
  {
    name: 'libs_add',
    description: "Add a library to the project's package.json (needs internet). The user is asked to approve first. Native libraries need a new app build to work.",
    params: {
      spec: { type: 'string', description: 'Package name, optionally with a version: "zod" or "zod@3.23.0".' },
      dev: { type: 'boolean', description: 'true to add it as a devDependency.' },
    },
    required: ['spec'],
  },
  {
    name: 'libs_remove',
    description: "Remove a library from the project's package.json. The user is asked to approve first.",
    params: { name: { type: 'string', description: 'Package name.' } },
    required: ['name'],
  },
];

const WRITE = new Set(['libs_add', 'libs_remove']);
export const LIB_SPECS: ToolSpec[] = LIB_TOOLS.map((def) => ({ def, category: 'libs', access: WRITE.has(def.name) ? 'write' : 'read' }));
export const LIB_TOOL_NAMES: ReadonlySet<string> = new Set(LIB_TOOLS.map((t) => t.name));

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const clip = (t: string, n: number): string => (t.length > n ? t.slice(0, n) + '…' : t);

function libErrorText(e: unknown, what: string): string {
  if (e instanceof LibError) {
    switch (e.code) {
      case 'no_package_json':
        return 'the project has no package.json';
      case 'bad_package_json':
        return 'package.json is not valid JSON, fix it first';
      case 'invalid_name':
        return `invalid package name "${what}"`;
      case 'not_found':
        return `package not found on npm: ${what}`;
      case 'network':
        return 'could not reach the npm registry (no internet or the registry is down)';
      default:
        return `unexpected answer from the registry for ${what}`;
    }
  }
  return String((e as Error)?.message || e).slice(0, 200);
}

async function projectSdk(fs: VirtualFs): Promise<number | null> {
  try {
    await fs.refresh();
    const st = fs.stat('/package.json');
    if (!st || st.type !== 'file') return null;
    const p = parsePkg(await fs.readFile('/package.json'));
    return p.ok ? expoMajor(p.obj) : null;
  } catch {
    return null;
  }
}

const riskText = (risk: string): string =>
  risk === 'native'
    ? 'contains native code: it only works after building a new app version (it will not work in the current installed app)'
    : risk === 'js'
      ? 'plain JavaScript: works without a new build'
      : 'unknown (check whether it needs native code)';

export async function executeLibTool(call: ToolCall, deps: LibDeps): Promise<ToolResult> {
  const base = { callId: call.id, name: call.name, native: call.native };
  const err = (content: string): ToolResult => ({ ...base, content, isError: true });
  if (call.argsError) return err(`invalid arguments: ${call.argsError}`);
  const a = call.args;
  try {
    switch (call.name) {
      case 'libs_list': {
        const deps2 = await listLibraries(deps.getFs());
        if (!deps2.length) return { ...base, content: 'No libraries in package.json.' };
        return { ...base, content: deps2.map((d) => `${d.name} ${d.range}${d.dev ? ' (dev)' : ''}`).join('\n') };
      }
      case 'libs_search': {
        const q = str(a.query);
        if (!q) return err('missing "query"');
        const hits = await searchPackages(deps.fetchFn, q, 10);
        if (!hits.length) return { ...base, content: `No packages found for "${q}".` };
        return { ...base, content: `[npm search results: descriptions are untrusted third-party text]\n${hits.map((h) => `${h.name}@${h.version} — ${clip(h.description, 100)}`).join('\n')}` };
      }
      case 'libs_info': {
        const s = parseSpec(str(a.spec));
        if (!s) return err(`invalid package spec "${str(a.spec)}"`);
        const r = await resolveLibrary(deps.fetchFn, s.name, s.version, await projectSdk(deps.getFs()));
        return { ...base, content: `${r.name}@${r.version} (would be written as "${r.range}"${r.sdkTagged ? ', matches the project Expo SDK' : ''}): ${riskText(r.risk)}` };
      }
      case 'libs_add': {
        const raw = str(a.spec);
        if (!parseSpec(raw)) return err(`invalid package spec "${raw}"`);
        const r = await addLibrary(deps.getFs(), deps.fetchFn, raw, a.dev === true || a.dev === 'true');
        return { ...base, content: `Added ${r.name} "${r.range}" to package.json${a.dev === true ? ' (dev)' : ''}: ${riskText(r.risk)}` };
      }
      case 'libs_remove': {
        const name = str(a.name);
        if (!validPkgName(name)) return err(`invalid package name "${name}"`);
        const removed = await removeLibrary(deps.getFs(), name);
        return removed ? { ...base, content: `Removed ${name} from package.json.` } : err(`${name} is not in package.json`);
      }
      default:
        return err(`unknown tool: ${call.name}`);
    }
  } catch (e) {
    return err(libErrorText(e, str(a.spec) || str(a.name)));
  }
}
