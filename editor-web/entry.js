// editor-web/entry.js
// صفحة المحرر (CodeMirror) — بتتجمّع بـ esbuild في ملف واحد بيشتغل بدون إنترنت.
// التجميع: npm run build:editor  →  src/screens/editor/editorAssets.generated.ts
import {
  EditorView, keymap, lineNumbers, Decoration,
  highlightActiveLine, highlightActiveLineGutter,
} from '@codemirror/view';
import { EditorState, StateField, StateEffect, Compartment } from '@codemirror/state';
import {
  defaultKeymap, history, historyKeymap, undo as cmUndo, redo as cmRedo,
  insertNewlineAndIndent, deleteCharBackward, indentMore, indentLess, indentSelection,
  toggleComment, copyLineDown, deleteLine, moveLineUp, moveLineDown, selectLine,
  cursorCharLeft, cursorCharRight, cursorLineUp, cursorLineDown,
} from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { json as jsonLang } from '@codemirror/lang-json';
import { markdown as mdLang } from '@codemirror/lang-markdown';
import { css as cssLang } from '@codemirror/lang-css';
import { html as htmlLang } from '@codemirror/lang-html';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  syntaxHighlighting, defaultHighlightStyle, indentOnInput, bracketMatching,
  foldGutter, foldKeymap, syntaxTree, indentUnit,
} from '@codemirror/language';
import {
  closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap,
  snippetCompletion, completionStatus, acceptCompletion, deleteBracketPair, CompletionContext,
} from '@codemirror/autocomplete';
import { indentationMarkers } from '@replit/codemirror-indentation-markers';
import { JSON_CHECK_SRC } from '../src/screens/editor/jsonCheck.ts';
import { lint } from './lint.js';
import { makeSources, importedNames } from './completions.js';

const checkJson = new Function(JSON_CHECK_SRC + '; return checkJson;')();

let view = null;
let keyboardLocked = true;
let searchMatches = [];
let searchIndex = -1;
let isWrapped = false;
let currentLanguage = 'tsx'; // ts | tsx | js | jsx | json | jsonc | md | css | html | text
let currentToken = 0;
let diagnosticsTimer = null;
let projectIndex = { files: [], packages: [] };
let currentPath = '';
let currentFileId = null;
const viewMemory = new Map(); // fileId -> { anchor, head, top }
const MAX_LINT_CHARS = 300000;
const COMMANDS = {
  toggleComment, duplicateLine: copyLineDown, deleteLine, moveLineUp, moveLineDown,
  indentMore, indentLess, indentAll: null, selectLine,
};

const wrapCompartment = new Compartment();

function post(type, payload) {
  try {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
  } catch (e) {
    // خارج التطبيق (اختبار): مفيش جسر
  }
}

// مكتبة TypeScript بتتحمّل من نص مضمّن في الصفحة، وبس لما نحتاجها (ملفات ts/js)
function ensureTs() {
  if (window.ts) return true;
  const src = window.__TS_SRC;
  if (!src) return false;
  try {
    const s = document.createElement('script');
    s.textContent = src;
    document.head.appendChild(s);
  } catch (e) {
    post('error', 'ts load failed: ' + String(e));
  }
  window.__TS_SRC = null;
  return !!window.ts;
}

const setMatches = StateEffect.define();
const matchesField = StateField.define({
  create() { return Decoration.none; },
  update(deco, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setMatches)) return effect.value;
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

function buildDecorations(matches, activeIdx) {
  const items = matches.map((m, i) =>
    Decoration.mark({ class: i === activeIdx ? 'search-match-active' : 'search-match' }).range(m.from, m.to)
  );
  items.sort((a, b) => a.from - b.from);
  return Decoration.set(items);
}

// ---- خطوط التسطير: أحمر متموّج للأخطاء، أصفر مستقيم للتحذيرات، أبيض مستقيم للتنبيهات ----
const setDiag = StateEffect.define();
const diagField = StateField.define({
  create() { return Decoration.none; },
  update(deco, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setDiag)) return effect.value;
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const SEVERITY_CLASS = { error: 'pf-err', warning: 'pf-warn', notice: 'pf-note' };
const SEVERITY_ORDER = { error: 0, warning: 1, notice: 2 };

function offsetOf(doc, line, col) {
  const ln = Math.max(1, Math.min(doc.lines, line));
  const info = doc.line(ln);
  return Math.min(info.to, info.from + Math.max(0, col - 1));
}

function buildDiagDecorations(doc, items) {
  const ranges = [];
  // الأخطر آخر عشان يتعرض فوق لو فيه تداخل
  const sorted = items.slice().sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]);
  for (const it of sorted) {
    let from = offsetOf(doc, it.line, it.col);
    let to = offsetOf(doc, it.endLine || it.line, it.endCol || it.col + 1);
    if (to <= from) {
      // بنهاية السطر: نسطّر آخر حرف قبلها، وغير كده حرف واحد
      if (from >= doc.length || doc.sliceString(from, from + 1) === '\n') from = Math.max(0, from - 1);
      to = Math.min(doc.length, from + 1);
    }
    if (to <= from) continue;
    ranges.push(Decoration.mark({ class: SEVERITY_CLASS[it.severity] }).range(from, to));
  }
  return Decoration.set(ranges, true);
}

function postDiagnostics(token, items, content) {
  const errors = [], warnings = [], notices = [];
  items.forEach((it, i) => {
    const item = { id: 'd' + i, code: it.code, line: it.line, col: it.col };
    if (it.args) item.args = it.args;
    if (it.message) item.message = it.message;
    (it.severity === 'error' ? errors : it.severity === 'warning' ? warnings : notices).push(item);
  });
  // نرسم التسطير بس لو النص ما اتغيرش من وقت الفحص
  if (view && token === currentToken && view.state.doc.toString() === content) {
    view.dispatch({ effects: setDiag.of(buildDiagDecorations(view.state.doc, items)) });
  }
  post('diagnostics', { token, errors, warnings, notices });
}

// فحص الكود الحقيقي: كل نوع ملف بقواعده. الأنواع اللي مفيش لها فاحص مش بتطلع أي شيء.
function runDiagnostics(content) {
  post('diagnosticsChecking', null);
  if (diagnosticsTimer) clearTimeout(diagnosticsTimer);
  const token = currentToken;
  const lang = currentLanguage;
  diagnosticsTimer = setTimeout(() => {
    let items = [];
    try {
      if (content.length > MAX_LINT_CHARS) {
        items = [{ severity: 'notice', code: 'tooLarge', line: 1, col: 1, endLine: 1, endCol: 2 }];
      } else if (lang === 'json' || lang === 'jsonc') {
        items = checkJson(content, lang === 'jsonc').map((d) => ({
          severity: d.severity, code: 'json', line: d.line, col: d.col, endLine: d.line, endCol: d.col + 1, message: d.message,
        }));
      } else if ((lang === 'ts' || lang === 'tsx' || lang === 'js' || lang === 'jsx') && ensureTs()) {
        items = lint(window.ts, content, lang);
      }
    } catch (e) {
      items = []; // فشل الفاحص نفسه: مانعرضش أخطاء مزيفة
    }
    postDiagnostics(token, items, content);
  }, 500);
}

function languageExtension(language) {
  if (language === 'ts' || language === 'tsx' || language === 'js' || language === 'jsx') {
    return javascript({ jsx: language === 'tsx' || language === 'jsx', typescript: language === 'ts' || language === 'tsx' });
  }
  if (language === 'json' || language === 'jsonc') return jsonLang();
  if (language === 'md') return mdLang();
  if (language === 'css') return cssLang();
  if (language === 'html') return htmlLang();
  return [];
}

const isCodeLang = (l) => l === 'ts' || l === 'tsx' || l === 'js' || l === 'jsx';
const completionSources = makeSources({
  snippetCompletion, syntaxTree,
  getIndex: () => projectIndex,
  getPath: () => currentPath,
  isTs: () => currentLanguage === 'ts' || currentLanguage === 'tsx',
});

// لازم تكون دالة ثابتة (نفس الهوية في كل مرة): CodeMirror بيقارن المصادر بالهوية،
// ولو اتغيرت كل مرة الإكمال بيفضل "معلّق" ومبيظهرش.
const combinedSource = (ctx) => {
  for (const src of completionSources) {
    const r = src(ctx);
    if (r) return r;
  }
  return null;
};

// كتابة حرف زي لوحة المفاتيح: بتمر على معالجات الإدخال (إغلاق الأقواس) وبتفعّل الإكمال
function typeText(v, text) {
  const { from, to } = v.state.selection.main;
  if (text.length === 1) {
    const handlers = v.state.facet(EditorView.inputHandler);
    for (const h of handlers) {
      if (h(v, from, to, text, () => v.state.update({ changes: { from, to, insert: text }, userEvent: 'input.type' }))) return;
    }
  }
  v.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + text.length },
    userEvent: 'input.type',
  });
}

function buildState(doc, language) {
  return EditorState.create({
    doc,
    extensions: [
      lineNumbers(),
      foldGutter(),
      history(),
      bracketMatching(),
      closeBrackets(),
      indentOnInput(),
      autocompletion({ maxRenderedOptions: 30 }),
      indentUnit.of('  '),
      isCodeLang(language) ? EditorState.languageData.of(() => [{ autocomplete: combinedSource }]) : [],
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      languageExtension(language),
      indentationMarkers({ highlightActiveBlock: true }),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      oneDark,
      matchesField,
      diagField,
      wrapCompartment.of(isWrapped ? [EditorView.lineWrapping] : []),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...foldKeymap]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          const text = update.state.doc.toString();
          post('contentChanged', { text, token: currentToken });
          clearSearch();
          runDiagnostics(text);
        }
      }),
      EditorView.theme({ '&': { height: '100%' } }),
    ],
  });
}

// فتح ملف جديد: حالة محرر جديدة بالكامل (لغة الملف + تاريخ تراجع نظيف)
function loadDoc(text, language, token, fileId) {
  rememberView();
  currentFileId = fileId || null;
  currentLanguage = language;
  currentToken = token;
  searchMatches = [];
  searchIndex = -1;
  const state = buildState(text, language);
  if (!view) {
    const host = document.getElementById('editor');
    host.innerHTML = '';
    view = new EditorView({ state, parent: host });
    applyKeyboardLock();
    post('ready', null);
  } else {
    view.setState(state);
    applyKeyboardLock();
    restoreView();
  }
  runDiagnostics(text);
}

function applyFontSize(n) {
  const v = Math.max(10, Math.min(28, Number(n) || 14));
  document.documentElement.style.setProperty('--pf-font', v + 'px');
  if (view) view.requestMeasure();
}

// نحفظ مكان المؤشر والتمرير لكل ملف، ونرجّعهم لما نفتح الملف تاني
function rememberView() {
  if (!view || !currentFileId) return;
  const sel = view.state.selection.main;
  viewMemory.set(currentFileId, { anchor: sel.anchor, head: sel.head, top: view.scrollDOM.scrollTop });
}

function restoreView() {
  const m = currentFileId ? viewMemory.get(currentFileId) : null;
  if (!view || !m) return;
  const len = view.state.doc.length;
  const anchor = Math.min(m.anchor, len);
  const head = Math.min(m.head, len);
  view.dispatch({ selection: { anchor, head } });
  const apply = () => { if (view) view.scrollDOM.scrollTop = m.top; };
  apply();
  requestAnimationFrame(apply);
  setTimeout(apply, 60);
}

function applyKeyboardLock() {
  if (!view) return;
  if (keyboardLocked) {
    view.contentDOM.setAttribute('inputmode', 'none');
  } else {
    view.contentDOM.removeAttribute('inputmode');
  }
  view.contentDOM.setAttribute('autocorrect', 'off');
  view.contentDOM.setAttribute('autocapitalize', 'off');
  view.contentDOM.setAttribute('spellcheck', 'false');
}

function runSearch(query, caseSensitive) {
  if (!view || !query) {
    clearSearch();
    return;
  }
  const text = view.state.doc.toString();
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  searchMatches = [];
  let from = 0;
  while (true) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    searchMatches.push({ from: idx, to: idx + needle.length });
    from = idx + needle.length;
  }
  searchIndex = searchMatches.length > 0 ? 0 : -1;
  applySearchHighlight();
  jumpToActiveMatch();
  post('searchResult', { total: searchMatches.length, index: searchIndex + 1 });
}

function applySearchHighlight() {
  if (!view) return;
  view.dispatch({ effects: setMatches.of(buildDecorations(searchMatches, searchIndex)) });
}

function jumpToActiveMatch() {
  if (!view || searchIndex === -1) return;
  const m = searchMatches[searchIndex];
  view.dispatch({
    selection: { anchor: m.from, head: m.to },
    effects: EditorView.scrollIntoView(m.from, { y: 'center' }),
  });
}

function searchStep(direction) {
  if (searchMatches.length === 0) return;
  searchIndex = (searchIndex + direction + searchMatches.length) % searchMatches.length;
  applySearchHighlight();
  jumpToActiveMatch();
  post('searchResult', { total: searchMatches.length, index: searchIndex + 1 });
}

function clearSearch() {
  searchMatches = [];
  searchIndex = -1;
  if (view) view.dispatch({ effects: setMatches.of(Decoration.none) });
}

function handleMessage(event) {
  try {
    const msg = JSON.parse(event.data);

    if (msg.type === 'init') {
      isWrapped = !!msg.payload.wrap;
      currentPath = msg.payload.path || '';
      if (msg.payload.fontSize) applyFontSize(msg.payload.fontSize);
      loadDoc(msg.payload.content, msg.payload.language, msg.payload.token, msg.payload.fileId);
    }

    if (msg.type === 'setFile' && view) {
      currentPath = msg.payload.path || '';
      loadDoc(msg.payload.text, msg.payload.language, msg.payload.token, msg.payload.fileId);
    }

    if (msg.type === 'setWrap') {
      isWrapped = !!msg.payload;
      if (view) {
        view.dispatch({
          effects: wrapCompartment.reconfigure(isWrapped ? [EditorView.lineWrapping] : []),
        });
      }
    }

    if (msg.type === 'insertText' && view) {
      typeText(view, String(msg.payload));
      view.focus();
    }

    if (msg.type === 'insertPair' && view) {
      // يدخل القوسين وبيحط المؤشر بينهم (ولو فيه نص محدد بيلفّه بيهم)
      const { from, to } = view.state.selection.main;
      const open = msg.payload.open;
      const close = msg.payload.close;
      const sel = view.state.sliceDoc(from, to);
      const start = from + open.length;
      view.dispatch({
        changes: { from, to, insert: open + sel + close },
        selection: sel ? { anchor: start, head: start + sel.length } : { anchor: start },
      });
      view.focus();
    }

    if (msg.type === 'setKeyboardLock') {
      keyboardLocked = !!msg.payload;
      applyKeyboardLock();
      if (!keyboardLocked && view) view.focus();
    }

    if (msg.type === 'command' && view) {
      if (msg.payload === 'undo') cmUndo(view);
      else if (msg.payload === 'redo') cmRedo(view);
      else if (msg.payload === 'selectAll') {
        view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
      }
      view.focus();
    }

    if (msg.type === 'keyboardCommand' && view) {
      const c = msg.payload;
      if (c === 'backspace') { if (!deleteBracketPair(view)) deleteCharBackward(view); }
      else if (c === 'newline') insertNewlineAndIndent(view);
      else if (c === 'tab') {
        const active = completionStatus(view.state) === 'active';
        if (active && acceptCompletion(view)) { /* قبلنا الإكمال */ }
        else if (active) { /* القائمة لسه بتظهر: مانكتبش مسافات بالغلط */ }
        else {
          const sel = view.state.selection.main;
          if (view.state.doc.lineAt(sel.from).number !== view.state.doc.lineAt(sel.to).number) indentMore(view);
          else typeText(view, '  ');
        }
      }
      else if (c === 'arrowLeft') cursorCharLeft(view);
      else if (c === 'arrowRight') cursorCharRight(view);
      else if (c === 'arrowUp') cursorLineUp(view);
      else if (c === 'arrowDown') cursorLineDown(view);
      view.focus();
    }

    if (msg.type === 'setIndex') {
      const idx = msg.payload || {};
      projectIndex = { files: idx.files || [], packages: idx.packages || [] };
    }

    if (msg.type === 'setFontSize') applyFontSize(msg.payload);

    // تشخيص الإكمال (للاختبار فقط): ماذا ترجّع المصادر عند المؤشر الحالي؟
    if (msg.type === 'debugComplete' && view) {
      const out = { imported: Array.from(importedNames(view.state.doc.toString())), docLen: view.state.doc.length, path: currentPath, hasFocus: view.hasFocus, status: completionStatus(view.state), sources: [] };
      try {
        const ctx = new CompletionContext(view.state, view.state.selection.main.head, true);
        completionSources.forEach((src, i) => {
          try {
            const r = src(ctx);
            out.sources.push({ i, from: r ? r.from : null, n: r ? r.options.length : 0, sample: r ? r.options.slice(0, 5).map((o) => o.label) : [],
              detailed: r ? r.options.filter((o) => o.detail && String(o.detail).indexOf('theme') >= 0).map((o) => o.label + '|' + o.detail) : [] });
          } catch (e) { out.sources.push({ i, error: String(e && e.stack || e) }); }
        });
      } catch (e) { out.error = String(e && e.stack || e); }
      post('debug', out);
    }

    if (msg.type === 'runCommand' && view) {
      const name = msg.payload;
      if (name === 'indentAll') {
        view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
        indentSelection(view);
        view.dispatch({ selection: { anchor: 0 } });
      } else if (COMMANDS[name]) {
        COMMANDS[name](view);
      }
      view.focus();
    }

    if (msg.type === 'search') {
      runSearch(msg.payload.query, !!msg.payload.caseSensitive);
    }
    if (msg.type === 'searchNext') searchStep(1);
    if (msg.type === 'searchPrev') searchStep(-1);
    if (msg.type === 'clearSearch') {
      clearSearch();
      post('searchResult', { total: 0, index: 0 });
    }
    if (msg.type === 'gotoLine' && view) {
      const lineNum = Math.max(1, Math.min(view.state.doc.lines, msg.payload));
      const line = view.state.doc.line(lineNum);
      view.dispatch({
        selection: { anchor: line.from },
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      });
      view.focus();
    }
  } catch (e) {
    post('error', String(e));
  }
}

// الرسائل اللي وصلت قبل ما الملف يخلص تشغيل كانت محفوظة في طابور في الصفحة
window.__pfHandler = handleMessage;
post('booted', null);
(window.__pfQueue || []).splice(0).forEach(handleMessage);
