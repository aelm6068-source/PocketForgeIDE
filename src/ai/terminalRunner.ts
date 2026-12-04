// src/ai/terminalRunner.ts
// طرفية الذكاء الاصطناعي: Shell فوق ملفات المشروع (GuardedFs). من غير مشغّل جافاسكربت: أمر node مش بيشتغل.
// الـ Shell بيحتفظ بالمجلد الحالي (cd) طول الحلقة الواحدة، وبيعمل refresh لقائمة الملفات قبل كل أمر.
import { createProjectStore } from '../terminal/projectStore';
import { Shell } from '../terminal/shell';
import type { Tr } from '../terminal/types';
import { translate } from '../i18n/translate';
import type { TranslationKey } from '../i18n/translations';
import { GuardedFs } from './guardedFs';
import type { TerminalRunner } from './terminalTool';

const tr: Tr = (key, params) => translate(key as TranslationKey, params);

export function createTerminalRunner(projectId: string): TerminalRunner {
  const shell = new Shell(new GuardedFs(createProjectStore(projectId)), tr, '/');
  return async (line) => {
    const res = await shell.run(line);
    return { text: res.lines.map((l) => l.text).join('\n'), code: res.code };
  };
}
