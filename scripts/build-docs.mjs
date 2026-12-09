// scripts/build-docs.mjs
// بيحوّل docs/ar/*.md (بترتيب docs/ar/index.json) لملف TypeScript واحد: src/docs/docsData.ts
// علشان تاب "توثيق التطبيق" يعرضهم من غير شبكة. الملف الناتج بيتعمل commit له.
//   node scripts/build-docs.mjs          يكتب الملف
//   node scripts/build-docs.mjs --check  يفشل (exit 1) لو الملف الحالي مش مطابق للمصدر
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'docs', 'ar');
const out = path.join(root, 'src', 'docs', 'docsData.ts');

const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
if (!Array.isArray(index) || index.length === 0) throw new Error('index.json فاضي أو مش مصفوفة');

const seen = new Set();
const entries = index.map((it) => {
  if (!it || typeof it.file !== 'string' || typeof it.title !== 'string') throw new Error('عنصر غلط في index.json');
  if (seen.has(it.file)) throw new Error('ملف مكرر في index.json: ' + it.file);
  seen.add(it.file);
  const p = path.join(dir, it.file);
  if (!fs.existsSync(p)) throw new Error('ملف مذكور في index.json وغير موجود: ' + it.file);
  const body = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim() + '\n';
  return { id: it.file.replace(/\.md$/, ''), file: it.file, title: it.title, body };
});
for (const f of fs.readdirSync(dir)) {
  if (f.endsWith('.md') && !seen.has(f)) console.warn('تنبيه: الملف ' + f + ' مش في index.json فمش هيظهر في التطبيق');
}

const src =
  '// src/docs/docsData.ts\n' +
  '// ملف مولَّد تلقائيًا من docs/ar بواسطة scripts/build-docs.mjs. متعدّلوش بإيدك: عدّل ملفات docs/ar وشغّل: npm run build:docs\n' +
  'export interface DocEntry {\n  id: string;\n  file: string;\n  title: string;\n  body: string;\n}\n\n' +
  'export const DOCS_AR: DocEntry[] = ' + JSON.stringify(entries, null, 2) + ';\n';

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (cur !== src) {
    console.error('src/docs/docsData.ts مش مطابق لـ docs/ar. شغّل: npm run build:docs');
    process.exit(1);
  }
  console.log('docsData.ts مطابق (' + entries.length + ' ملف)');
} else {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, src);
  console.log('اتكتب ' + path.relative(root, out) + ' (' + entries.length + ' ملف)');
}
