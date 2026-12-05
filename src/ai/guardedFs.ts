// src/ai/guardedFs.ts
// نظام ملفات للطرفية بتاعة الذكاء الاصطناعي: نفس VirtualFs بس قراءة الملفات الحساسة (أسرار، مسارات متجاهلة)
// بترجّع علامة "blocked" بدل المحتوى، زي ما أدوات read_file بتحجب. بترجّع نص (مش خطأ) علشان
// grep -r و ls -l يكملوا من غير ما ينهاروا عند أول ملف محجوب.
import { VirtualFs } from '../terminal/vfs';
import { contentVerdict } from './contextFiles';
import { blockedMarker } from './shellPolicy';

export class GuardedFs extends VirtualFs {
  async readFile(abs: string): Promise<string> {
    const text = await super.readFile(abs);
    const marker = blockedMarker(contentVerdict(abs.replace(/^\/+/, ''), text));
    return marker ?? text;
  }
}
