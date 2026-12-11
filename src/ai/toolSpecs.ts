// src/ai/toolSpecs.ts
// أدوات الملفات الحالية موسومة بتصنيفها. القراءة مباشرة، والكتابة بتروح لمنطقة الانتظار (staged).
import { WRITE_TOOLS } from './agentTools';
import type { ToolSpec } from './toolRegistry';
import { READ_TOOLS } from './tools';

export const READ_SPECS: ToolSpec[] = READ_TOOLS.map((def) => ({ def, category: 'files', access: 'read' }));
export const AGENT_SPECS: ToolSpec[] = [
  ...READ_SPECS,
  ...WRITE_TOOLS.map((def): ToolSpec => ({ def, category: 'files', access: 'write', staged: true })),
];
