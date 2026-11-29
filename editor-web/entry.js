// editor-web/entry.js
// صفحة المحرر (CodeMirror) — بتتجمّع بـ esbuild في ملف واحد بيشتغل بدون إنترنت.
// التجميع: npm run build:editor  →  src/screens/editor/editorAssets.generated.ts
import {
  EditorView, keymap, lineNumbers, Decoration,
  highlightActiveLine, highlightActiveLineGutter,
} from '@codemirror/view';
import { EditorState, StateField, StateEffect, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, undo as cmUndo, redo as cmRedo } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { json as jsonLang } from '@codemirror/lang-json';
import { markdown as mdLang } from '@codemirror/lang-markdown';
import { css as cssLang } from '@codemirror/lang-css';
import { html as htmlLang } from '@codemirror/lang-html';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  syntaxHighlighting, defaultHighlightStyle, indentOnInput, bracketMatching,
  foldGutter, foldKeymap,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { indentationMarkers } from '@replit/codemirror-indentation-markers';
import { JSON_CHECK_SRC } from '../src/screens/editor/jsonCheck.ts';
import { lint } from './lint.js';

const checkJson = new Function(JSON_CHECK_SRC + '; return checkJson;')();

let view = null;
let keyboardLocked = true;
let searchMatches = [];
let searchIndex = -1;
let isWrapped = false;
let currentLanguage = 'tsx'; // ts | tsx | js | jsx | json | jsonc | md | css | html | text
let currentToken = 0;
let diagnosticsTimer = null;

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
      if (lang === 'json' || lang === 'jsonc') {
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
      autocompletion(),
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
function loadDoc(text, language, token) {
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
  }
  runDiagnostics(text);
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
      loadDoc(msg.payload.content, msg.payload.language, msg.payload.token);
    }

    if (msg.type === 'setFile' && view) {
      loadDoc(msg.payload.text, msg.payload.language, msg.payload.token);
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
      const pos = view.state.selection.main.head;
      view.dispatch({
        changes: { from: pos, to: pos, insert: msg.payload },
        selection: { anchor: pos + msg.payload.length },
      });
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
      const { state, dispatch } = view;
      const pos = state.selection.main.head;
      if (msg.payload === 'backspace') {
        if (pos > 0) dispatch({ changes: { from: pos - 1, to: pos, insert: '' } });
      } else if (msg.payload === 'newline') {
        dispatch({ changes: { from: pos, to: pos, insert: '\n' }, selection: { anchor: pos + 1 } });
      } else if (msg.payload === 'tab') {
        dispatch({ changes: { from: pos, to: pos, insert: '  ' }, selection: { anchor: pos + 2 } });
      } else if (msg.payload === 'arrowLeft') {
        dispatch({ selection: { anchor: Math.max(0, pos - 1) } });
      } else if (msg.payload === 'arrowRight') {
        dispatch({ selection: { anchor: Math.min(state.doc.length, pos + 1) } });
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
