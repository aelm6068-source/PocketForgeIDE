// src/docs/docsMarkdown.ts
// محلل Markdown صغير لملفات التوثيق (دوال نقية): عناوين، فقرات، قوايم (متداخلة ومرقمة)، اقتباس، كود، جداول (كنص ثابت)، خط فاصل.
// الـ inline: **عريض** و `كود` و [نص](رابط).
export interface Inline {
  text: string;
  bold?: boolean;
  code?: boolean;
  link?: string;
}
export type DocBlock =
  | { type: 'heading'; level: 1 | 2 | 3; spans: Inline[] }
  | { type: 'p'; spans: Inline[] }
  | { type: 'li'; depth: number; marker: string; spans: Inline[] }
  | { type: 'quote'; spans: Inline[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'rule' };

export function parseInlineDoc(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith('**')) for (const inner of parseInlineDoc(tok.slice(2, -2))) out.push({ ...inner, bold: true }); // **`كود`** و **نص [رابط](x)**
    else if (tok.startsWith('`')) out.push({ text: tok.slice(1, -1), code: true });
    else {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) out.push({ text: lm[1], link: lm[2] });
      else out.push({ text: tok });
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text: '' }];
}

export function parseDoc(md: string): DocBlock[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: DocBlock[] = [];
  let para: string[] = [];
  let quote: string[] = [];
  let table: string[] = [];
  let li: { depth: number; marker: string; raw: string } | null = null;
  let code: string[] | null = null;
  let lang = '';

  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', spans: parseInlineDoc(para.join(' ')) });
    para = [];
  };
  const flushQuote = () => {
    if (quote.length) blocks.push({ type: 'quote', spans: parseInlineDoc(quote.join(' ')) });
    quote = [];
  };
  const flushTable = () => {
    if (table.length) blocks.push({ type: 'code', lang: '', code: table.join('\n') });
    table = [];
  };
  const flushLi = () => {
    if (li) blocks.push({ type: 'li', depth: li.depth, marker: li.marker, spans: parseInlineDoc(li.raw) });
    li = null;
  };
  const flushAll = () => {
    flushPara();
    flushQuote();
    flushTable();
    flushLi();
  };

  for (const line of lines) {
    const fence = line.match(/^\s*```\s*([\w+#.-]*)\s*$/);
    if (code !== null) {
      if (fence && !fence[1]) {
        blocks.push({ type: 'code', lang, code: code.join('\n') });
        code = null;
      } else code.push(line);
      continue;
    }
    if (fence) {
      flushAll();
      code = [];
      lang = fence[1] ?? '';
      continue;
    }
    if (!line.trim()) {
      flushAll();
      continue;
    }
    const h = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (h) {
      flushAll();
      const level = Math.min(h[1].length, 3) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, spans: parseInlineDoc(h[2].trim()) });
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushAll();
      blocks.push({ type: 'rule' });
      continue;
    }
    if (/^\s*\|/.test(line)) {
      flushPara();
      flushQuote();
      flushLi();
      table.push(line.trimEnd());
      continue;
    }
    const q = line.match(/^\s{0,3}>\s?(.*)$/);
    if (q) {
      flushPara();
      flushTable();
      flushLi();
      quote.push(q[1].trim());
      continue;
    }
    const item = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (item) {
      flushPara();
      flushQuote();
      flushTable();
      flushLi();
      const depth = Math.min(Math.floor(item[1].replace(/\t/g, '  ').length / 2), 3);
      const marker = /^\d/.test(item[2]) ? item[2] : '•';
      li = { depth, marker, raw: item[3].trim() };
      continue;
    }
    if (li && /^\s+\S/.test(line)) {
      li.raw += ' ' + line.trim(); // سطر مكمّل لعنصر القايمة
      continue;
    }
    flushQuote();
    flushTable();
    flushLi();
    para.push(line.trim());
  }
  if (code !== null) blocks.push({ type: 'code', lang, code: code.join('\n') });
  flushAll();
  return blocks;
}

// اسم الملف المستهدف لو الرابط داخلي (ينتهي بـ .md)، وإلا null
export function internalDocTarget(link: string): string | null {
  const clean = link.split('#')[0].split('?')[0];
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean) || !clean.endsWith('.md')) return null;
  const parts = clean.split('/');
  return parts[parts.length - 1] || null;
}
