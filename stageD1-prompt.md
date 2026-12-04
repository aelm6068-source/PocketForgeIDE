# مهمة: المرحلة D1 — موصل GitHub لأدوات الذكاء الاصطناعي (PocketForge)

الفرع: `editor-stage1` (آخر commit قبل المهمة `61626e8`). الملف المرفق: `stageD1-githubconnector.zip` (أو من فرع `stage5-upload-inbox` لو مرفقتش).

## القواعد الثابتة (التزم بها حرفيًا)
- ممنوع دمج أي PR. ممنوع لمس أي أسرار أو مفاتيح.
- مسموح بس إصلاحات توافق صغيرة لـ tsc، وبلّغ عنها.
- لو الاختبار فشل: لا commit ولا APK، وابعت المخرجات كاملة.
- لا تعدّل أي اختبارات أو توقيتات. لا تعمل commit للـ zip أو للبرومبتات.
- لا تلمس `src/screens/editor/` ولا `editor-web/` ولا `scripts/`.
- ده شغل طبقة الذكاء الاصطناعي فقط، مالوش علاقة بمهمة المحرر.

## الخطوات
1. `git checkout editor-stage1 && git pull`. تأكد إن آخر commit فيه `61626e8` (لو مش موجود، قف وبلّغ).
2. فك الـ zip فوق جذر المشروع. بيضيف 2 ملف جديد بس:
   - `src/ai/githubTools.ts`
   - `src/ai/connectors.ts`
   وبيستبدل `src/ai/toolConfirm.ts` (الجديد بيعرض كل معاملات الأدوات غير الطرفية).
3. عدّل ملف `src/components/ai/ToolPermissionsCard.tsx`:
   - القديم: `new Set<ToolCategory>(['files', 'terminal'])`
   - الجديد: `new Set<ToolCategory>(['files', 'terminal', 'connectors'])`
4. عدّل `src/ai/useAiChat.ts` (4 تعديلات):
   a. بعد سطر `import { createTerminalRunner } from './terminalRunner';` أضف:
   ```ts
   import { CONNECTOR_SPECS, executeConnector, isConnectorTool } from './connectors';
   import { connectorsInstructions } from './githubTools';
   ```
   b. القديم: `const specs = selectTools([...(mode === 'agent' ? AGENT_SPECS : READ_SPECS), ...TERMINAL_SPECS], toolPrefsStore.get());`
      الجديد: `const specs = selectTools([...(mode === 'agent' ? AGENT_SPECS : READ_SPECS), ...TERMINAL_SPECS, ...CONNECTOR_SPECS], toolPrefsStore.get());`
   c. القديم: `(c) => (c.name === TERMINAL_TOOL.name ? executeTerminal(c, runTerminal) : ws ? executeAgentTool(c, ws) : executeTool(c, toolCtx)),`
      الجديد:
      ```ts
      (c) =>
        isConnectorTool(c.name)
          ? executeConnector(c)
          : c.name === TERMINAL_TOOL.name
            ? executeTerminal(c, runTerminal)
            : ws
              ? executeAgentTool(c, ws)
              : executeTool(c, toolCtx),
      ```
   d. القديم: `const sys = \`${req.system}\n\n${ws ? agentInstructions() : toolsInstructions()}\`;`
      الجديد:
      ```ts
      const withConnectors = specs.some((s) => s.category === 'connectors');
      const sys = `${req.system}\n\n${ws ? agentInstructions() : toolsInstructions()}${withConnectors ? `\n\n${connectorsInstructions()}` : ''}`;
      ```
   e. في `onTool`: القديم `String(c.args.path ?? c.args.query ?? c.args.prefix ?? c.args.command ?? '')`
      الجديد `String(c.args.path ?? c.args.query ?? c.args.prefix ?? c.args.command ?? c.args.repo ?? '')`
5. `npm ci` ثم `npx tsc --noEmit`. لو في أخطاء توافق صغيرة أصلحها وبلّغ بيها (مثلًا نوع `fetch` أو `ToolParam`: لو `ToolParam` مش بتقبل الشكل المستخدم في `githubTools.ts`، طابقه مع تعريفه الحقيقي في `toolTypes.ts` من غير تغيير السلوك).
6. شغّل اختبارات المشروع الموجودة (smoke) لو في، وأي فشل = قف وابعت المخرجات.
7. commit رسالته `feat(ai): GitHub connector tools (stage D1)` و push على `editor-stage1`، وشغّل workflow `Build test APK`، وابعت تقرير .md فيه: الـ commit، نتيجة tsc، أي إصلاحات، رابط الـ run والـ APK.
