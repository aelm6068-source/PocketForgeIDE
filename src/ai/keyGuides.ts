// src/ai/keyGuides.ts
// بيانات دليل "إزاي أجيب المفتاح؟" لكل مزوّد. النصوص نفسها في src/i18n/keyGuide.ts.
// آخر تحقق من الحدود والأسعار: ديسمبر 2026 (بتتغيّر من عند المزوّدين).
import type { ProviderId } from './providers';

export type GuideKind = 'free' | 'limited' | 'paid';

export interface KeyGuide {
  kind: GuideKind;
  steps: string[]; // مفاتيح ترجمة
  notes: string[]; // مفاتيح ترجمة
  warnNotes: string[]; // أي من notes يظهر بلون التحذير
  limitsUrl?: string;
}

export const KEY_GUIDES: Record<ProviderId, KeyGuide> = {
  gemini: {
    kind: 'free',
    steps: ['ai_guide_gemini_1', 'ai_guide_gemini_2', 'ai_guide_gemini_3'],
    notes: ['ai_guide_gemini_n1', 'ai_guide_gemini_n2'],
    warnNotes: ['ai_guide_gemini_n2'],
    limitsUrl: 'https://aistudio.google.com/rate-limit',
  },
  openrouter: {
    kind: 'free',
    steps: ['ai_guide_openrouter_1', 'ai_guide_openrouter_2', 'ai_guide_openrouter_3'],
    notes: ['ai_guide_openrouter_n1', 'ai_guide_openrouter_n2'],
    warnNotes: [],
    limitsUrl: 'https://openrouter.ai/docs/limits',
  },
  huggingface: {
    kind: 'limited',
    steps: ['ai_guide_huggingface_1', 'ai_guide_huggingface_2', 'ai_guide_huggingface_3'],
    notes: ['ai_guide_huggingface_n1', 'ai_guide_huggingface_n2'],
    warnNotes: ['ai_guide_huggingface_n1'],
    limitsUrl: 'https://huggingface.co/docs/inference-providers/pricing',
  },
  anthropic: {
    kind: 'paid',
    steps: ['ai_guide_anthropic_1', 'ai_guide_anthropic_2', 'ai_guide_anthropic_3'],
    notes: ['ai_guide_anthropic_n1'],
    warnNotes: ['ai_guide_anthropic_n1'],
  },
  openai: {
    kind: 'paid',
    steps: ['ai_guide_openai_1', 'ai_guide_openai_2', 'ai_guide_openai_3'],
    notes: ['ai_guide_openai_n1'],
    warnNotes: ['ai_guide_openai_n1'],
  },
};
