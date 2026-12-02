// src/screens/editor/editorHtml.ts
// صفحة المحرر الجاهزة: كل المكتبات (CodeMirror + TypeScript) مضمّنة جوا التطبيق،
// فالمحرر بيشتغل بدون إنترنت. الكود المصدر في editor-web/entry.js
// والتجميع بـ `npm run build:editor` (بيولّد editorAssets.generated.ts).
import { EDITOR_ASSETS_BUILT, EDITOR_JS, TS_LIB_JS } from './editorAssets.generated';

const STYLE = `
    html, body, #editor { height: 100%; }
    html, body { margin: 0; padding: 0; background: #100E17; overflow: hidden; }
    .cm-editor { height: 100%; }
    .cm-scroller {
      font-family: 'JetBrains Mono', monospace;
      font-size: var(--pf-font, 14px);
      -webkit-overflow-scrolling: touch;
      overflow-y: auto !important;
      overflow-x: auto !important;
    }
    /* مساحة فاضية بعد آخر سطر (حوالي 15 سطر) عشان تقدر ترفع الأسطر الأخيرة لفوق */
    .cm-content { padding-bottom: calc(var(--pf-font, 14px) * 1.4 * 15) !important; }
    .cm-gutters { background: #100E17 !important; border-right: 1px solid #322C47 !important; }
    .cm-activeLine { background: rgba(107, 92, 246, 0.08) !important; }
    .cm-activeLineGutter { background: rgba(107, 92, 246, 0.15) !important; }
    .cm-foldGutter .cm-gutterElement {
      cursor: pointer; color: #948FB0; font-size: 13px; text-align: center; padding: 0 3px;
    }
    .search-match { background: rgba(107, 92, 246, 0.35); }
    .search-match-active { background: rgba(107, 92, 246, 0.7); }
    /* أحمر متموّج = خطأ، أصفر مستقيم = تحذير، أبيض مستقيم = تنبيه */
    .pf-err { text-decoration: underline wavy #F25C5C; text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
    .pf-warn { text-decoration: underline solid #F2B84C; text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
    .pf-note { text-decoration: underline solid #FFFFFF; text-decoration-thickness: 1px; text-underline-offset: 3px; }
`;

// يلتقط الرسائل بدري (قبل ما سكريبت المحرر يشتغل) ويحفظها في طابور
const EARLY = `
    window.__pfQueue = [];
    window.__pfHandler = null;
    function __pfEarly(e) {
      if (window.__pfHandler) window.__pfHandler(e);
      else window.__pfQueue.push(e);
    }
    document.addEventListener('message', __pfEarly);
    window.addEventListener('message', __pfEarly);
    function __pfReport(m) {
      try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', payload: m })); } catch (x) {}
    }
    window.addEventListener('error', function (e) { __pfReport(String(e.message || e)); });
    window.addEventListener('unhandledrejection', function (e) { __pfReport('rejection: ' + String(e.reason)); });
    setTimeout(function () {
      var el = document.getElementById('pf-status');
      if (el) el.textContent = 'Editor failed to start.';
    }, 8000);
`;

// نص آمن جوا <script>: لازم ما يظهرش فيه "</script"
function safeScriptText(s: string): string {
  return s.split('</script').join('<\\/script').split('<!--').join('<\\!--');
}

let cached: string | null = null;

export function getEditorHtml(): string {
  if (cached) return cached;

  const status = EDITOR_ASSETS_BUILT
    ? 'Loading editor...'
    : 'Editor bundle is missing. Run: npm run build:editor';

  const tsLiteral = TS_LIB_JS
    ? safeScriptText(JSON.stringify(TS_LIB_JS))
    : 'null';

  cached =
    '<!DOCTYPE html><html><head><meta charset="utf-8" />' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />' +
    '<style>' + STYLE + '</style></head><body>' +
    '<div id="editor"><div id="pf-status" style="color:#948FB0;font:13px sans-serif;padding:16px">' + status + '</div></div>' +
    '<script>' + EARLY + '</script>' +
    '<script>window.__TS_SRC=' + tsLiteral + ';</script>' +
    '<script>' + safeScriptText(EDITOR_JS) + '</script>' +
    '</body></html>';
  return cached;
}
