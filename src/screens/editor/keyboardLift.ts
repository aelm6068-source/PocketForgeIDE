// src/screens/editor/keyboardLift.ts
// لو أندرويد ما رفعش الشاشة فوق الكيبورد بنفسه، بنحسب الرفعة المطلوبة بنفسنا.
// barBottom: أسفل شريط الرموز على الشاشة، kbTop: أعلى نقطة في الكيبورد.
// بنضيف التداخل على الرفعة الحالية، فلو النظام رفع لوحده التداخل بيبقى صفر والرفعة تفضل صفر.
export function nextLift(current: number, barBottom: number, kbTop: number): number {
  const overlap = barBottom - kbTop;
  return Math.max(0, Math.round(current + overlap));
}
