// src/ai/shellPolicy.ts
// سياسة أمر الطرفية للذكاء الاصطناعي (دوال نقية): الأمر ده "قراءة" ولا "تغيير"؟
// القاعدة: قراءة بس لو كل أمر في السطر من قايمة القراءة الصريحة ومفيش إعادة توجيه (> أو >>).
// أي حاجة تانية (rm, mv, cp, mkdir, touch, curl, wget, npm add...) أو سطر مش مفهوم = تغيير = بيطلب موافقة.
import { parse, tokenize } from '../terminal/parser';

export const READ_ONLY_COMMANDS: ReadonlySet<string> = new Set([
  'pwd', 'cd', 'ls', 'cat', 'echo', 'head', 'tail', 'wc', 'tree', 'grep', 'find', 'sort', 'uniq', 'cut', 'help',
]);
const PKG_READ_SUBS: ReadonlySet<string> = new Set(['list', 'ls']);

export function classifyCommand(line: string): 'read' | 'write' {
  let statements;
  try {
    statements = parse(tokenize(line));
  } catch {
    return 'write';
  }
  for (const st of statements) {
    for (const cmd of st.pipeline.commands) {
      if (cmd.redirect) return 'write';
      if (cmd.argv.length === 0) continue;
      const name = cmd.argv[0].value;
      if (READ_ONLY_COMMANDS.has(name)) continue;
      if ((name === 'npm' || name === 'pf') && cmd.argv[1] && PKG_READ_SUBS.has(cmd.argv[1].value)) continue;
      return 'write';
    }
  }
  return 'read';
}

// بدل محتوى الملفات الحساسة في ناتج الأوامر (نفس حكم أدوات القراءة): الأسرار والمسارات المتجاهلة
export function blockedMarker(verdict: string): string | null {
  if (verdict === 'secret') return '[blocked: this file looks like it contains a secret]';
  if (verdict === 'path' || verdict === 'binary') return '[blocked: this path is ignored, secret or binary]';
  return null;
}
