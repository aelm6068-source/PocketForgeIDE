// src/ai/geminiGuard.ts
// تقوية مسار أدوات Gemini (دوال نقية، من غير شبكة):
// 1) Gemini 3 وما بعده بيرفض (400) أي functionCall في دور الأدوات الحالي من غير thoughtSignature.
//    لما الدور مجاش من Gemini نفسه (مثلًا بعد تبديل المزوّد في نص الحلقة) بنحط التوقيع البديل الي
//    الوثائق الرسمية بتسمح بيه للأجزاء الي مش من الـ API.
// 2) Gemini ساعات بيرد بـ finishReason=MALFORMED_FUNCTION_CALL ونص فاضي من غير خطأ. بنعيد المحاولة مرة واحدة،
//    ولو فضل فاضي بنرمي خطأ واضح بسبب الرد بدل "empty" الغامضة.
export const DUMMY_SIGNATURE = 'skip_thought_signature_validator';

// gemini-3 / gemini-3.1 / gemini-4 ... (مش 2.x ولا gemma)
export function needsSignature(model: string): boolean {
  const m = /(?:^|\/)gemini-(\d+)/i.exec(model);
  return !!m && Number(m[1]) >= 3;
}

export interface CallLike {
  name: string;
  args: Record<string, unknown>;
}

// أجزاء functionCall لدور موديل مش جاي من Gemini. أول جزء بس بياخد التوقيع (قاعدة التوازي في الوثائق).
export function geminiCallParts(model: string, calls: CallLike[]): any[] {
  const sign = needsSignature(model);
  return calls.map((c, i) => ({
    functionCall: { name: c.name, args: c.args },
    ...(sign && i === 0 ? { thoughtSignature: DUMMY_SIGNATURE } : {}),
  }));
}

// سبب الرد الفاضي من رد Gemini الخام (أو null لو الرد مش فاضي بسبب معروف)
export function emptyReason(json: any): string | null {
  const block = json?.promptFeedback?.blockReason;
  if (typeof block === 'string' && block) return `blocked: ${block}`;
  const fr = json?.candidates?.[0]?.finishReason;
  if (typeof fr === 'string' && fr && fr !== 'STOP') return fr;
  return null;
}

export function isMalformed(json: any): boolean {
  return json?.candidates?.[0]?.finishReason === 'MALFORMED_FUNCTION_CALL';
}

export interface StepLike {
  text: string;
  toolCalls: unknown[];
}

// بينفّذ الطلب ويفك الرد. لو الرد فاضي من Gemini بسبب MALFORMED_FUNCTION_CALL بيعيد مرة واحدة.
// بيرجّع step=null + السبب لو فضل فاضي (المتصل هو الي يرمي الخطأ).
export async function runGuarded<T extends StepLike>(
  isGemini: boolean,
  fetchJson: () => Promise<any>,
  decode: (j: any) => T,
): Promise<{ step: T | null; reason: string }> {
  let reason = 'empty';
  const attempts = isGemini ? 2 : 1;
  for (let i = 0; i < attempts; i++) {
    const json = await fetchJson();
    const step = decode(json);
    if (step.text.trim() || step.toolCalls.length > 0) return { step, reason: '' };
    reason = (isGemini ? emptyReason(json) : null) ?? 'empty';
    if (!(isGemini && isMalformed(json))) break; // إعادة المحاولة للـ MALFORMED بس
  }
  return { step: null, reason };
}
