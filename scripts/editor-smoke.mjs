// scripts/editor-smoke.mjs
// اختبار دخان للمحرر في Chromium حقيقي: لازم يشتغل بدون أي طلب شبكة.
// التشغيل (بعد npm run build:editor):
//   npm i --no-save playwright && npx playwright install chromium && node scripts/editor-smoke.mjs
import { build } from 'esbuild';
import { chromium } from 'playwright';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-editor-'));
const outFile = path.join(tmp, 'editorHtml.mjs');
await build({
  entryPoints: [path.join(root, 'src/screens/editor/editorHtml.ts')],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'error',
});
const { getEditorHtml } = await import(pathToFileURL(outFile).href);
const html = getEditorHtml();
if (html.includes('Editor bundle is missing')) {
  console.error('FAIL: editorAssets.generated.ts لم يُبنَ (شغّل npm run build:editor)');
  process.exit(1);
}

const failures = [];
const check = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' ' + extra));
  if (!cond) failures.push(name);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
const netRequests = [];
await page.route('**/*', (route) => {
  const u = route.request().url();
  if (u.startsWith('http://') || u.startsWith('https://')) {
    netRequests.push(u);
    return route.abort();
  }
  return route.continue();
});
await page.goto('about:blank');
// الجسر المزيف: لازم يتعرّف قبل setContent (الـ window بيفضل نفسه بعد setContent)
await page.evaluate(() => {
  window.__msgs = [];
  window.ReactNativeWebView = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };
});
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(m.text()); });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

const send = (type, payload) =>
  page.evaluate(([t, p]) => window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: t, payload: p }) })), [type, payload]);
const waitMsg = (pred, ms = 8000) =>
  page.waitForFunction((src) => window.__msgs.some(new Function('m', 'return (' + src + ')(m)')), pred.toString(), { timeout: ms });
const msgs = () => page.evaluate(() => window.__msgs);

await page.setContent(html, { waitUntil: 'load' });
await waitMsg((m) => m.type === 'booted');
await send('init', { content: 'const a: number = ;\n', language: 'ts', token: 1, wrap: true });
await waitMsg((m) => m.type === 'ready');
check('editor mounted (.cm-content)', (await page.locator('.cm-content').count()) === 1);
check('wrap applied from init', (await page.locator('.cm-lineWrapping').count()) === 1);
await waitMsg((m) => m.type === 'diagnostics' && m.payload.token === 1);
let d = (await msgs()).filter((m) => m.type === 'diagnostics').pop().payload;
check('ts: real syntax error reported', d.errors.length >= 1, JSON.stringify(d));
check('squiggle: red wavy class on the error', (await page.locator('.pf-err').count()) >= 1);

// ملفات ts/js/tsx/jsx سليمة لازم تطلع صفر أخطاء (كان بيظهر خطأ كاذب عن --jsx)
let tk = 100;
for (const [lang, code] of [
  ['ts', "export const colors = {\n  a: '#fff',\n};\n"],
  ['js', "export const colors = {\n  a: '#fff',\n};\n"],
  ['jsx', 'export default function A() { return <div/>; }'],
  ['tsx', 'export default function A(): JSX.Element { return <div/>; }'],
]) {
  tk += 1;
  await send('setFile', { text: code, language: lang, token: tk });
  await waitMsg(new Function('m', 'return m.type === "diagnostics" && m.payload.token === ' + tk));
  const dd = (await msgs()).filter((m) => m.type === 'diagnostics' && m.payload.token === tk).pop().payload;
  check(lang + ': valid file has zero errors', dd.errors.length === 0 && dd.warnings.length === 0, JSON.stringify(dd));
}

// تحذيرات وتنبيهات حقيقية + خطوط التسطير
await send('setFile', {
  text: "import { zzz } from 'x';\nconsole.log(1);\nvar a = 1;\nexport const b = a == 2;\n",
  language: 'ts', token: 200,
});
await waitMsg((m) => m.type === 'diagnostics' && m.payload.token === 200);
const wd = (await msgs()).filter((m) => m.type === 'diagnostics' && m.payload.token === 200).pop().payload;
check('warning: unused import found', wd.warnings.some((w) => w.code === 'unusedImport' && w.args.name === 'zzz'), JSON.stringify(wd));
check('notices: console.log / var / ==', ['consoleLog', 'varKeyword', 'looseEquality'].every((c) => wd.notices.some((n) => n.code === c)), JSON.stringify(wd));
check('no errors for that file', wd.errors.length === 0, JSON.stringify(wd));
check('squiggle: yellow class for warnings', (await page.locator('.pf-warn').count()) >= 1);
check('squiggle: white class for notices', (await page.locator('.pf-note').count()) >= 1);
check('squiggle: no red class when no errors', (await page.locator('.pf-err').count()) === 0);

await send('setFile', { text: '{\n "a": 1,\n}', language: 'json', token: 2 });
await waitMsg((m) => m.type === 'diagnostics' && m.payload.token === 2);
d = (await msgs()).filter((m) => m.type === 'diagnostics').pop().payload;
check('json: trailing comma error on line 3', d.errors.length === 1 && d.errors[0].line === 3, JSON.stringify(d));

await send('setFile', { text: '{"a":1}', language: 'json', token: 3 });
await waitMsg((m) => m.type === 'diagnostics' && m.payload.token === 3);
d = (await msgs()).filter((m) => m.type === 'diagnostics').pop().payload;
check('json: valid file has no errors', d.errors.length === 0 && d.warnings.length === 0, JSON.stringify(d));

await send('setFile', { text: 'export default function A() { return <div/>; }', language: 'tsx', token: 4 });
await waitMsg((m) => m.type === 'diagnostics' && m.payload.token === 4);
d = (await msgs()).filter((m) => m.type === 'diagnostics').pop().payload;
check('tsx: valid file has no errors', d.errors.length === 0, JSON.stringify(d));

await send('setFile', { text: 'h1 { color: red }', language: 'css', token: 5 });
await waitMsg((m) => m.type === 'diagnostics' && m.payload.token === 5);
d = (await msgs()).filter((m) => m.type === 'diagnostics').pop().payload;
check('css: no fake errors', d.errors.length === 0 && d.warnings.length === 0, JSON.stringify(d));

await send('insertText', 'XYZ');
await waitMsg((m) => m.type === 'contentChanged' && m.payload.token === 5);
const cc = (await msgs()).filter((m) => m.type === 'contentChanged').pop().payload;
check('typing reports contentChanged with the current token', cc.token === 5 && cc.text.includes('XYZ'), JSON.stringify(cc));

// أزرار شريط الرموز: القوسين بيتحطوا والمؤشر بينهم
await send('setFile', { text: 'x', language: 'ts', token: 300 });
await page.evaluate(() => {});
await send('command', 'selectAll');
await send('insertPair', { open: '(', close: ')' });
await waitMsg((m) => m.type === 'contentChanged' && m.payload.token === 300 && m.payload.text === '(x)');
check('insertPair wraps the selection', true);
await send('setFile', { text: '', language: 'ts', token: 301 });
await send('insertPair', { open: '{', close: '}' });
await send('insertText', 'a');
await waitMsg((m) => m.type === 'contentChanged' && m.payload.token === 301 && m.payload.text === '{a}');
check('insertPair puts the cursor between the pair', true);


// ---------- المرحلة 5: كتابة ذكية، إكمال الكود، أدوات التحرير ----------
let tk5 = 500;
const openDoc = async (text, language, path = 'src/App.tsx') => {
  tk5 += 1;
  await send('setFile', { text, language, token: tk5, path });
  return tk5;
};
const typeChars = async (str) => { for (const ch of str) await send('insertText', ch); };
const waitText = (token, text, ms = 8000) =>
  page.waitForFunction(
    ([t, x]) => window.__msgs.some((m) => m.type === 'contentChanged' && m.payload.token === t && m.payload.text === x),
    [token, text], { timeout: ms });
const tryWaitText = async (token, text) => { try { await waitText(token, text); return true; } catch { return false; } };
const lastText = async (token) => {
  const all = (await msgs()).filter((m) => m.type === 'contentChanged' && m.payload.token === token);
  return all.length ? all[all.length - 1].payload.text : null;
};
const debugDump = async (tag) => {
  const before = (await msgs()).filter((m) => m.type === 'debug').length;
  await send('debugComplete', null);
  try {
    await page.waitForFunction((n) => window.__msgs.filter((m) => m.type === 'debug').length > n, before, { timeout: 3000 });
    const d = (await msgs()).filter((m) => m.type === 'debug').pop().payload;
    console.log('DEBUG[' + tag + '] ' + JSON.stringify(d));
  } catch { console.log('DEBUG[' + tag + '] no reply'); }
  const tip = await page.evaluate(() => { const t = document.querySelector('.cm-tooltip'); return t ? t.className + ' | ' + t.textContent.slice(0, 120) : 'no .cm-tooltip in DOM'; });
  console.log('DEBUG[' + tag + '] tooltip: ' + tip);
};
const tooltipHas = async (label) => {
  try {
    await page.waitForFunction(
      (l) => [...document.querySelectorAll('.cm-tooltip-autocomplete li')].some((li) => li.textContent.includes(l)),
      label, { timeout: 6000 });
    return true;
  } catch { return false; }
};

let t5 = await openDoc('', 'ts');
await send('insertText', '{');
await send('keyboardCommand', 'newline');
check('newline auto-indents between braces', await tryWaitText(t5, '{\n  \n}'), JSON.stringify(await lastText(t5)));

t5 = await openDoc('', 'ts');
await send('insertText', '(');
await send('keyboardCommand', 'backspace');
check('backspace removes an auto-closed pair', await tryWaitText(t5, ''), JSON.stringify(await lastText(t5)));

t5 = await openDoc('a\nb', 'ts');
await send('command', 'selectAll');
await send('runCommand', 'toggleComment');
check('toggleComment comments the selected lines', await tryWaitText(t5, '// a\n// b'), JSON.stringify(await lastText(t5)));

t5 = await openDoc('a', 'ts');
await send('runCommand', 'duplicateLine');
check('duplicateLine copies the line', await tryWaitText(t5, 'a\na'), JSON.stringify(await lastText(t5)));

await send('setIndex', {
  files: [{ path: 'src/theme/colors.ts', exports: [['colors', 'variable']], def: null }],
  packages: ['react', 'expo'],
});
t5 = await openDoc('', 'ts', 'src/App.tsx');
await typeChars('colors');
const okTip = await tooltipHas('colors');
if (!okTip) await debugDump('colors');
check('autocomplete offers a project export', okTip);
// CodeMirror بيتجاهل القبول لأول 75ms بعد ظهور القائمة (interactionDelay) — بنستنى زي المستخدم الحقيقي
await page.waitForTimeout(400);
await send('keyboardCommand', 'tab');
check(
  'accepting adds the import automatically',
  await tryWaitText(t5, "import { colors } from './theme/colors';\ncolors"),
  JSON.stringify(await lastText(t5))
);

t5 = await openDoc('', 'ts', 'src/App.tsx');
await typeChars("import a from './th");
const okImp = await tooltipHas('./theme/colors');
if (!okImp) await debugDump('import');
check('import path completion lists project files', okImp);
t5 = await openDoc('', 'ts', 'src/App.tsx');
await typeChars("import a from 'ex");
check('import path completion lists packages', await tooltipHas('expo'));

t5 = await openDoc('', 'tsx', 'src/App.tsx');
await typeChars('<View on');
check('JSX props completion for React Native components', await tooltipHas('onLayout'));

await send('setFontSize', 20);
check(
  'font size can be changed',
  (await page.evaluate(() => getComputedStyle(document.querySelector('.cm-scroller')).fontSize)) === '20px'
);

await send('setWrap', false);
check('wrap can be turned off', (await page.locator('.cm-lineWrapping').count()) === 0);

check('no network requests at all (offline)', netRequests.length === 0, netRequests.join(', '));
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
if (consoleErrors.length) console.log('CONSOLE: ' + consoleErrors.slice(0, 10).join(' || '));
const errMsgs = (await msgs()).filter((m) => m.type === 'error');
check('no error messages posted to the app', errMsgs.length === 0, JSON.stringify(errMsgs));

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (failures.length) {
  console.error('\nFAILED: ' + failures.join(', '));
  process.exit(1);
}
console.log('\nAll editor smoke checks passed.');
