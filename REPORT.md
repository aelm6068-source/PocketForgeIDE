# PocketForgeIDE — سجل العمل

## G2: تنظيف المستودع وتحديث GitHub Actions

- **الأساس:** `main` عند `2fa821bca9fe058e1d9f96d7649b8590250b855b`؛ فرع العمل `cleanup-g2`.
- **الفروع البعيدة المحذوفة:** `agent-mode`, `ai-plan-mode`, `ai-read-tools`, `app-polish`, `attach-media`, `build-apk`, `connectors`, `icons-tab`, `libs-nav`. اجتازت جميعها فحص كونها أسلافًا لـ`origin/main` قبل الحذف؛ لا فروع متخطاة. بقي الوسم `backup-before-g1` كما هو.
- **الملفات المحذوفة:** `.replit`, `editor-stage6-fix3.zip`, `stageB-terminaltool.zip`, `stageB-terminaltool (1).zip`.
- **إصدارات Actions:** في `build-apk.yml`: `checkout@v4 → v7`, `setup-node@v4 → v7`, `setup-java@v4 → v6`. وفي `deploy-relay.yml`: `checkout@v4 → v7` فقط. الإصدارات الرسمية المنشورة وقت العمل: [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1)، [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0)، [setup-java v6.3.0](https://github.com/actions/setup-java/releases/tag/v6.3.0)؛ ملفات `action.yml` لهذه الإصدارات تحدد `runs.using: node24`.
- **الفحوص المحلية:** `npm ci` ناجح؛ `npx tsc --noEmit` ناجح؛ `node scripts/build-docs.mjs --check` ناجح (18 ملفًا مطابقًا)؛ smoke test للمحرر في Chromium ناجح؛ `git diff --check` ناجح. تثبيت Playwright مؤقت ولم يغيّر `package.json` أو `package-lock.json`، ولم يُعدّل ملف الاختبار.
- **ملاحظات التبعيات:** `npm ci` أظهر تحذيرات تقادم لـ`uuid@3.4.0` و`uuid@7.0.3`، ونتيجة تدقيق بـ22 ثغرة (9 متوسطة، 11 عالية، 2 حرجة)، وتحذير سماح install-script لـ`esbuild`; لم تفشل الفحوص بسببها.
- **الالتزام / PR / Build test APK / إصدار APK:** تُستكمل بعد رفع الفرع وفتح PR وتشغيل workflow؛ تُسجل روابطها ورقم `test-N` وSHA-256 في سجل التسليم النهائي.
