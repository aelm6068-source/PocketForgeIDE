// src/ai/providersTools.ts
// إرسال خطوة واحدة مع أدوات لأي مزوّد: بيبني الطلب (toolFormats) وبيفك الرد. مفيش حلقة هنا.
// Gemini: رد فاضي بسبب MALFORMED_FUNCTION_CALL بيتعاد مرة (geminiGuard).
import { AiError, authHeaders, call, jsonHeaders, type ProviderId } from './providers';
import { runGuarded } from './geminiGuard';
import { decodeStep, encodeStep } from './toolFormats';
import type { AgentMessage, StepResult, ToolDef } from './toolTypes';

export async function sendStep(
  provider: ProviderId,
  key: string,
  model: string,
  system: string,
  messages: AgentMessage[],
  tools: ToolDef[],
): Promise<StepResult> {
  const { url, body } = encodeStep(provider, model, system, messages, tools);
  const out = await runGuarded(
    provider === 'gemini',
    () => call(url, { method: 'POST', headers: { ...jsonHeaders, ...authHeaders(provider, key) }, body: JSON.stringify(body) }),
    (json) => decodeStep(provider, json),
  );
  if (!out.step) throw new AiError('bad_response', out.reason);
  return out.step;
}
