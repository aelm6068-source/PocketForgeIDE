// src/docs/docsSearch.ts
// بحث بسيط في التوثيق (دوال نقية): بيتجاهل التشكيل والتطويل وبيوحّد أشكال الألف والياء، وكل كلمات البحث لازم تكون موجودة.
import type { DocEntry } from './docsData';

export function normalizeAr(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

export interface DocHit {
  id: string;
  title: string;
  snippet: string;
  score: number;
}

const strip = (l: string): string =>
  l
    .replace(/^\s*(#{1,6}|>|[-*]|\d+\.)\s*/, '')
    .replace(/[*`]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();

export function searchDocs(docs: DocEntry[], query: string, maxSnippet = 110): DocHit[] {
  const terms = normalizeAr(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits: DocHit[] = [];
  for (const d of docs) {
    const nt = normalizeAr(d.title);
    const nb = normalizeAr(d.body);
    if (!terms.every((t) => nt.includes(t) || nb.includes(t))) continue;
    let score = 0;
    for (const t of terms) {
      if (nt.includes(t)) score += 50;
      let from = 0;
      let n = 0;
      while (n < 20 && (from = nb.indexOf(t, from)) !== -1) {
        n++;
        from += t.length;
      }
      score += n;
    }
    let snippet = '';
    for (const line of d.body.split('\n')) {
      const nl = normalizeAr(line);
      if (terms.some((t) => nl.includes(t)) && strip(line)) {
        snippet = strip(line);
        break;
      }
    }
    if (snippet.length > maxSnippet) snippet = snippet.slice(0, maxSnippet).trimEnd() + '…';
    hits.push({ id: d.id, title: d.title, snippet, score });
  }
  return hits.sort((a, b) => b.score - a.score);
}
