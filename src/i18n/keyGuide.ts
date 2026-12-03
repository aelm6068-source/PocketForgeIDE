// src/i18n/keyGuide.ts
// نصوص دليل "إزاي أجيب المفتاح؟" في إعداد الذكاء الاصطناعي (components/ai/KeyGuideCard.tsx).
// الحدود والأسعار بتتغيّر من عند المزوّدين: آخر تحقق ديسمبر 2026.
export const keyGuide = {
  ar: {
    ai_guide_toggle: 'إزاي أجيب المفتاح؟',
    ai_guide_kind_free: 'فيه طبقة مجانية بحدود',
    ai_guide_kind_limited: 'مش مجاني للمستخدم العادي',
    ai_guide_kind_paid: 'مدفوع (محتاج رصيد)',
    ai_guide_steps: 'الخطوات',
    ai_guide_notes: 'لازم تعرف',
    ai_guide_limits_link: 'شوف الحدود الحالية عند المزوّد',
    ai_guide_disclaimer: 'الحدود والأسعار بتتغيّر من المزوّد. اللي هنا آخر ما اتأكدنا منه (ديسمبر 2026).',

    ai_guide_gemini_1: 'افتح صفحة المفاتيح من زرار "احصل على مفتاح" وسجّل دخول بحساب جوجل.',
    ai_guide_gemini_2: 'اضغط "Create API key" واختار مشروع (أو اعمل مشروع جديد).',
    ai_guide_gemini_3: 'انسخ المفتاح والصقه في خانة المفتاح هنا، وبعدين اضغط "اختبار وحفظ".',
    ai_guide_gemini_n1: 'الطبقة المجانية بتغطي موديلات Flash و Flash-Lite من غير بطاقة. بعض الموديلات الأقوى مفيهاش طبقة مجانية. الحدود (طلبات في الدقيقة وفي اليوم) بتتحدد لكل مشروع وبتتصفّر نص الليل بتوقيت المحيط الهادي.',
    ai_guide_gemini_n2: 'على الطبقة المجانية جوجل ممكن تستخدم اللي بتبعته لتحسين منتجاتها. متبعتش أكواد سرية أو مفاتيح.',

    ai_guide_openrouter_1: 'سجّل حساب في OpenRouter من زرار "احصل على مفتاح".',
    ai_guide_openrouter_2: 'اعمل مفتاح جديد (Create Key) وانسخه.',
    ai_guide_openrouter_3: 'الصقه هنا، وبعدين اختار موديل مكتوب جنبه "مجاني" (اسمه بينتهي بـ :free).',
    ai_guide_openrouter_n1: 'الموديلات المجانية: 20 طلب في الدقيقة و50 طلب في اليوم. لو اشتريت رصيد بقيمة 10 دولار أو أكتر مرة واحدة، الحد اليومي بيبقى 1000 طلب.',
    ai_guide_openrouter_n2: 'قايمة الموديلات المجانية بتتغيّر، فممكن موديل يختفي أو يبقى مدفوع.',

    ai_guide_huggingface_1: 'سجّل حساب في Hugging Face من زرار "احصل على مفتاح".',
    ai_guide_huggingface_2: 'اعمل توكن من نوع Fine-grained وفعّل فيه تصريح "Make calls to Inference Providers".',
    ai_guide_huggingface_3: 'انسخ التوكن والصقه هنا.',
    ai_guide_huggingface_n1: 'المستخدم المجاني مالوش رصيد شهري على Inference Providers حاليًا: لازم تشتري رصيد، أو تشترك في PRO (بيدّي رصيد شهري 2 دولار).',
    ai_guide_huggingface_n2: 'ممكن تلاقي موديلات عليها علامة "مجاني" حسب المزوّد، بس اتأكد من صفحة الأسعار قبل ما تعتمد عليها.',

    ai_guide_anthropic_1: 'سجّل دخول في Anthropic Console من زرار "احصل على مفتاح".',
    ai_guide_anthropic_2: 'من الإعدادات (Settings) افتح API keys واعمل مفتاح جديد.',
    ai_guide_anthropic_3: 'انسخ المفتاح والصقه هنا.',
    ai_guide_anthropic_n1: 'مفيش طبقة مجانية: لازم تضيف رصيد دفع في حسابك قبل ما المفتاح يشتغل.',

    ai_guide_openai_1: 'ادخل صفحة المفاتيح من زرار "احصل على مفتاح" وسجّل دخول.',
    ai_guide_openai_2: 'اعمل مفتاح جديد (Create new secret key) وانسخه فورًا، لأنه بيظهر مرة واحدة بس.',
    ai_guide_openai_3: 'الصق المفتاح هنا.',
    ai_guide_openai_n1: 'مفيش طبقة مجانية: لازم تضيف رصيد دفع في حسابك قبل ما المفتاح يشتغل.',
  },
  en: {
    ai_guide_toggle: 'How do I get a key?',
    ai_guide_kind_free: 'Has a free tier with limits',
    ai_guide_kind_limited: 'Not free for regular users',
    ai_guide_kind_paid: 'Paid (needs credit)',
    ai_guide_steps: 'Steps',
    ai_guide_notes: 'Good to know',
    ai_guide_limits_link: "See the provider's current limits",
    ai_guide_disclaimer: 'Limits and prices change on the provider side. This is what we last verified (December 2026).',

    ai_guide_gemini_1: 'Open the keys page with the "Get a key" button and sign in with a Google account.',
    ai_guide_gemini_2: 'Tap "Create API key" and pick a project (or create a new one).',
    ai_guide_gemini_3: 'Copy the key, paste it in the key field here, then tap "Test and save".',
    ai_guide_gemini_n1: 'The free tier covers Flash and Flash-Lite models with no card. Some stronger models have no free tier. Limits (requests per minute and per day) apply per project and reset at midnight Pacific time.',
    ai_guide_gemini_n2: 'On the free tier Google may use what you send to improve its products. Do not send secret code or keys.',

    ai_guide_openrouter_1: 'Create an OpenRouter account with the "Get a key" button.',
    ai_guide_openrouter_2: 'Create a new key (Create Key) and copy it.',
    ai_guide_openrouter_3: 'Paste it here, then pick a model marked "Free" (its name ends with :free).',
    ai_guide_openrouter_n1: 'Free models: 20 requests per minute and 50 per day. If you buy $10 or more of credit once, the daily limit becomes 1,000 requests.',
    ai_guide_openrouter_n2: 'The free model list changes, so a model can disappear or become paid.',

    ai_guide_huggingface_1: 'Create a Hugging Face account with the "Get a key" button.',
    ai_guide_huggingface_2: 'Create a Fine-grained token and enable the "Make calls to Inference Providers" permission.',
    ai_guide_huggingface_3: 'Copy the token and paste it here.',
    ai_guide_huggingface_n1: 'Free users currently get no monthly credit for Inference Providers: you must buy credit or subscribe to PRO (which includes $2 of monthly credit).',
    ai_guide_huggingface_n2: 'Some models may show a "Free" tag depending on the provider, but check the pricing page before relying on it.',

    ai_guide_anthropic_1: 'Sign in to the Anthropic Console with the "Get a key" button.',
    ai_guide_anthropic_2: 'Open Settings, then API keys, and create a new key.',
    ai_guide_anthropic_3: 'Copy the key and paste it here.',
    ai_guide_anthropic_n1: 'There is no free tier: you must add paid credit to your account before the key works.',

    ai_guide_openai_1: 'Open the keys page with the "Get a key" button and sign in.',
    ai_guide_openai_2: 'Create a new secret key and copy it right away, because it is shown only once.',
    ai_guide_openai_3: 'Paste the key here.',
    ai_guide_openai_n1: 'There is no free tier: you must add paid credit to your account before the key works.',
  },
};
