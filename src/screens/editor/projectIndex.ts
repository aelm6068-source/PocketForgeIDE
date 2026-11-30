// src/screens/editor/projectIndex.ts
// فهرس خفيف لملفات المشروع (الأسماء المُصدَّرة + المكتبات) لإكمال الكود والاستيراد التلقائي.
// دوال نقية بدون أي اعتماد على React Native (قابلة للاختبار في Node).

export type ExportKind = 'function' | 'class' | 'variable' | 'type' | 'interface' | 'enum';

export interface IndexFile {
  path: string;
  exports: Array<[string, ExportKind]>;
  def: string | null;
}

export interface ProjectIndex {
  files: IndexFile[];
  packages: string[];
}

export const MAX_INDEX_FILES = 300;
export const MAX_FILE_CHARS = 200_000;

const CODE_FILE = /\.(tsx?|jsx?|mjs|cjs)$/i;
export const isIndexableFile = (name: string) => CODE_FILE.test(name) && !/\.d\.ts$/i.test(name);

// يشيل التعليقات (بدون ما يبوّظ النصوص) عشان "export" جوا تعليق مايتحسبش
function stripComments(src: string): string {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') i++;
    } else if (c === '/' && d === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
    } else if (c === '"' || c === "'" || c === '`') {
      const q = c;
      out += c;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') { out += src[i]; i++; }
        if (i < n) { out += src[i]; i++; }
      }
      if (i < n) { out += src[i]; i++; }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

export function extractExports(src: string): { exports: Array<[string, ExportKind]>; def: string | null } {
  const text = stripComments(src.length > MAX_FILE_CHARS ? src.slice(0, MAX_FILE_CHARS) : src);
  const found = new Map<string, ExportKind>();
  let def: string | null = null;
  let m: RegExpExecArray | null;

  const decl = /^[ \t]*export\s+(?!default\b)(?:declare\s+)?(?:abstract\s+)?(async\s+function\*?|function\*?|class|const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm;
  while ((m = decl.exec(text))) {
    const k = m[1].replace(/\s+/g, ' ');
    const kind: ExportKind =
      k.includes('function') ? 'function'
      : k === 'class' ? 'class'
      : k === 'type' ? 'type'
      : k === 'interface' ? 'interface'
      : k === 'enum' ? 'enum'
      : 'variable';
    found.set(m[2], kind);
  }

  // export { a, b as c }  /  export { a } from './x'  (أسماء التصدير فقط)
  const list = /^[ \t]*export\s+(?:type\s+)?\{([^}]*)\}/gm;
  while ((m = list.exec(text))) {
    m[1].split(',').forEach((part) => {
      const p = part.trim().replace(/^type\s+/, '');
      if (!p) return;
      const as = /\bas\s+([A-Za-z_$][\w$]*)$/.exec(p);
      const name = as ? as[1] : /^([A-Za-z_$][\w$]*)$/.exec(p)?.[1];
      if (name && name !== 'default') found.set(name, 'variable');
      if (as && as[1] === 'default') {
        const orig = /^([A-Za-z_$][\w$]*)\s+as\b/.exec(p);
        if (orig) def = orig[1];
      }
    });
  }

  const dn = /^[ \t]*export\s+default\s+(?:async\s+)?(?:function\*?|class)\s+([A-Za-z_$][\w$]*)/m.exec(text);
  if (dn) def = dn[1];
  else {
    const di = /^[ \t]*export\s+default\s+([A-Za-z_$][\w$]*)\s*;?\s*$/m.exec(text);
    if (di) def = di[1];
  }

  return { exports: Array.from(found.entries()), def };
}

export function parsePackageDeps(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const o = JSON.parse(json);
    const names = new Set<string>();
    ['dependencies', 'devDependencies', 'peerDependencies'].forEach((k) => {
      if (o && typeof o[k] === 'object' && o[k]) Object.keys(o[k]).forEach((n) => names.add(n));
    });
    return Array.from(names).sort();
  } catch {
    return [];
  }
}

export function buildIndex(files: IndexFile[], packages: string[]): ProjectIndex {
  const sorted = files
    .filter((f) => f.exports.length > 0 || f.def)
    .slice()
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .slice(0, MAX_INDEX_FILES);
  return { files: sorted, packages };
}
