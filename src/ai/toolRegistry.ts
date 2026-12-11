// src/ai/toolRegistry.ts
// سجل أدوات الذكاء الاصطناعي: كل أداة ليها تصنيف ونوع وصول، والمستخدم بيتحكم في كل تصنيف (مقفول / اسأل / تلقائي).
// دوال نقية (من غير react ولا شبكة) علشان تتختبر.
import type { ToolDef } from './toolTypes';

export type ToolCategory = 'files' | 'terminal' | 'ai' | 'icons' | 'libs' | 'connectors';
export const CATEGORIES: ToolCategory[] = ['files', 'terminal', 'ai', 'icons', 'libs', 'connectors'];

// off = الموديل مبيشوفش أدوات التصنيف ده | ask = كل استدعاء بيسأل | auto = القراءة تلقائية وأي تغيير بيسأل
export type Permission = 'off' | 'ask' | 'auto';
export const PERMISSIONS: Permission[] = ['off', 'ask', 'auto'];
export type ToolPrefs = Record<ToolCategory, Permission>;

export const DEFAULT_PREFS: ToolPrefs = { files: 'auto', terminal: 'off', ai: 'off', icons: 'off', libs: 'off', connectors: 'off' };

// تصنيفات محتاجة إنترنت. الباقي بيشتغل أوفلاين.
export const ONLINE_CATEGORIES: ReadonlySet<ToolCategory> = new Set<ToolCategory>(['ai', 'connectors']);

export interface ToolSpec {
  def: ToolDef;
  category: ToolCategory;
  access: 'read' | 'write';
  // لو الأداة نفسها بتشغّل أوامر (زي الطرفية): نوع الوصول بيتحدد من معاملات الاستدعاء، ويغلب على access
  accessOf?: (args: Record<string, unknown>) => 'read' | 'write';
  // true = الأداة بتحط تعديل في منطقة الانتظار بس (الموافقة بتحصل على كارت التعديلات)، فمفيش سؤال لكل استدعاء
  staged?: boolean;
}

export function normalizePrefs(raw: unknown): ToolPrefs {
  const out: ToolPrefs = { ...DEFAULT_PREFS };
  if (raw && typeof raw === 'object') {
    for (const c of CATEGORIES) {
      const v = (raw as Record<string, unknown>)[c];
      if (typeof v === 'string' && (PERMISSIONS as string[]).includes(v)) out[c] = v as Permission;
    }
  }
  return out;
}

// الأدوات الي الموديل يشوفها: التصنيفات الي مش مقفولة بس
export function selectTools(specs: ToolSpec[], prefs: ToolPrefs): ToolSpec[] {
  return specs.filter((s) => prefs[s.category] !== 'off');
}

// الاستدعاء ده محتاج موافقة المستخدم؟
export function needsApproval(spec: ToolSpec, prefs: ToolPrefs, args?: Record<string, unknown>): boolean {
  const p = prefs[spec.category];
  if (p === 'off') return false; // مش هيتنفّذ أصلًا
  if (spec.staged) return false;
  if (p === 'ask') return true;
  const access = spec.accessOf ? spec.accessOf(args ?? {}) : spec.access;
  return access === 'write';
}
