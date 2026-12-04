// src/ai/terminalTool.ts
// أداة run_command: بتشغّل سطر أوامر في طرفية التطبيق الافتراضية فوق ملفات المشروع. التنفيذ الفعلي بيتحقن (runner).
import { classifyCommand } from './shellPolicy';
import type { ToolSpec } from './toolRegistry';
import type { ToolCall, ToolDef, ToolResult } from './toolTypes';

export const MAX_COMMAND_CHARS = 2000;
export const MAX_OUTPUT_CHARS = 12000;

export const TERMINAL_TOOL: ToolDef = {
  name: 'run_command',
  description:
    'Run one command line in the app\'s project terminal. It is a sandboxed virtual shell over the saved project files, not a real OS shell. ' +
    'Supported: pwd cd ls cat echo head tail wc tree grep find sort uniq cut, mkdir touch rm cp mv, redirects (> >>), pipes (|), && and ;, curl, wget, and npm/pf (add, remove, list, search). ' +
    'No node, python or git. Prefer list_files, read_file and search_files for reading. ' +
    'It sees saved files only, not changes you proposed with write_file or edit_file. Changes made here are applied to the project immediately and the user is asked first.',
  params: { command: { type: 'string', description: 'The command line, for example "grep -rn TODO src".' } },
  required: ['command'],
};

export const TERMINAL_SPECS: ToolSpec[] = [
  {
    def: TERMINAL_TOOL,
    category: 'terminal',
    access: 'write',
    accessOf: (args) => (typeof args.command === 'string' ? classifyCommand(args.command) : 'write'),
  },
];

export type TerminalRunner = (line: string) => Promise<{ text: string; code: number }>;

export async function executeTerminal(call: ToolCall, run: TerminalRunner): Promise<ToolResult> {
  const base = { callId: call.id, name: call.name, native: call.native };
  const fail = (content: string): ToolResult => ({ ...base, content, isError: true });
  if (call.argsError) return fail(`invalid arguments: ${call.argsError}`);
  const command = typeof call.args.command === 'string' ? call.args.command.trim() : '';
  if (!command) return fail('missing "command"');
  if (command.length > MAX_COMMAND_CHARS) return fail(`command is too long (max ${MAX_COMMAND_CHARS} characters)`);
  try {
    const r = await run(command);
    let text = r.text;
    if (text.length > MAX_OUTPUT_CHARS) text = text.slice(0, MAX_OUTPUT_CHARS) + `\n… [output truncated at ${MAX_OUTPUT_CHARS} characters, narrow the command]`;
    if (!text.trim()) text = r.code === 0 ? '(no output)' : '';
    return { ...base, content: r.code !== 0 ? `${text}${text ? '\n' : ''}[exit code ${r.code}]` : text };
  } catch (e) {
    return fail(String((e as Error)?.message || e));
  }
}
