// src/screens/editor/editorHtml.ts
import { JSON_CHECK_SRC } from './jsonCheck';

export function getEditorHtml(): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body, #editor {
      height: 100%;
    }
    html, body {
      margin: 0; padding: 0;
      background: #100E17;
      overflow: hidden;
    }
    .cm-editor {
      height: 100%;
    }
    .cm-scroller {
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px;
      -webkit-overflow-scrolling: touch;
      overflow-y: auto !important;
      overflow-x: auto !important;
    }
    .cm-gutters {
      background: #100E17 !important;
      border-right: 1px solid #322C47 !important;
    }
    .cm-activeLine {
      background: rgba(107, 92, 246, 0.08) !important;
    }
    .cm-activeLineGutter {
      background: rgba(107, 92, 246, 0.15) !important;
    }
    .cm-foldGutter .cm-gutterElement {
      cursor: pointer;
      color: #948FB0;
      font-size: 13px;
      text-align: center;
      padding: 0 3px;
    }
    .search-match {
      background: rgba(107, 92, 246, 0.35);
    }
    .search-match-active {
      background: rgba(107, 92, 246, 0.7);
    }
  </style>
</head>
<body>
  <div id="editor"></div>

  <script type="module">
    import * as ts from 'https://esm.sh/typescript@5.4.5';
    import {
      EditorView, keymap, lineNumbers, Decoration,
      highlightActiveLine, highlightActiveLineGutter,
    } from 'https://esm.sh/@codemirror/view@6';
    import { EditorState, StateField, StateEffect, Compartment } from 'https://esm.sh/@codemirror/state@6';
    import { defaultKeymap, history, historyKeymap, undo as cmUndo, redo as cmRedo } from 'https://esm.sh/@codemirror/commands@6';
    import { javascript } from 'https://esm.sh/@codemirror/lang-javascript@6';
    import { oneDark } from 'https://esm.sh/@codemirror/theme-one-dark@6';
    import {
      syntaxHighlighting, defaultHighlightStyle, indentOnInput, bracketMatching,
      foldGutter, foldKeymap,
    } from 'https://esm.sh/@codemirror/language@6';
    import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap } from 'https://esm.sh/@codemirror/autocomplete@6';
    import { indentationMarkers } from 'https://esm.sh/@replit/codemirror-indentation-markers@6';

    // لغات إضافية: لو واحدة فشل تحميلها المحرر يكمّل من غيرها
    const optional = async (url, pick) => {
      try { const m = await import(url); return m[pick]; } catch (e) { return null; }
    };
    const jsonLang = await optional('https://esm.sh/@codemirror/lang-json@6', 'json');
    const mdLang = await optional('https://esm.sh/@codemirror/lang-markdown@6', 'markdown');
    const cssLang = await optional('https://esm.sh/@codemirror/lang-css@6', 'css');
    const htmlLang = await optional('https://esm.sh/@codemirror/lang-html@6', 'html');

    ${JSON_CHECK_SRC}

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
      window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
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

    // فحص الكود الحقيقي: كل نوع ملف بقواعده. الأنواع اللي مفيش لها فاحص مش بتطلع أي خطأ.
    function runDiagnostics(content) {
      post('diagnosticsChecking', null);
      if (diagnosticsTimer) clearTimeout(diagnosticsTimer);
      const token = currentToken;
      const lang = currentLanguage;
      diagnosticsTimer = setTimeout(() => {
        const errors = [];
        const warnings = [];
        const notices = [];
        try {
          if (lang === 'json' || lang === 'jsonc') {
            checkJson(content, lang === 'jsonc').forEach((d, i) => {
              const item = { id: 'diag-' + i, line: d.line, col: d.col, message: d.message };
              (d.severity === 'error' ? errors : warnings).push(item);
            });
          } else if (lang === 'ts' || lang === 'tsx' || lang === 'js' || lang === 'jsx') {
            const isJsx = lang === 'tsx' || lang === 'jsx';
            const result = ts.transpileModule(content, {
              fileName: 'file.' + lang,
              reportDiagnostics: true,
              compilerOptions: {
                jsx: isJsx ? ts.JsxEmit.React : undefined,
                target: ts.ScriptTarget.ESNext,
                module: ts.ModuleKind.ESNext,
                allowJs: true,
                checkJs: false,
              },
            });
            (result.diagnostics || []).forEach((d, i) => {
              const message = ts.flattenDiagnosticMessageText(d.messageText, '\\n');
              let line = 1, col = 1;
              if (d.file && typeof d.start === 'number') {
                const pos = d.file.getLineAndCharacterOfPosition(d.start);
                line = pos.line + 1; col = pos.character + 1;
              }
              const item = { id: 'diag-' + i, line, col, message };
              if (d.category === 1) errors.push(item);
              else warnings.push(item);
            });
          }
        } catch (e) {
          // فشل الفاحص نفسه: مانعرضش أخطاء مزيفة
        }
        post('diagnostics', { token, errors, warnings, notices });
      }, 500);
    }

    function languageExtension(language) {
      const jsx = language === 'tsx' || language === 'jsx';
      const typescript = language === 'ts' || language === 'tsx';
      if (language === 'ts' || language === 'tsx' || language === 'js' || language === 'jsx') {
        return javascript({ jsx, typescript });
      }
      if ((language === 'json' || language === 'jsonc') && jsonLang) return jsonLang();
      if (language === 'md' && mdLang) return mdLang();
      if (language === 'css' && cssLang) return cssLang();
      if (language === 'html' && htmlLang) return htmlLang();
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
        view = new EditorView({ state, parent: document.getElementById('editor') });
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

    document.addEventListener('message', handleMessage);
    window.addEventListener('message', handleMessage);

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
            dispatch({ changes: { from: pos, to: pos, insert: '\\n' }, selection: { anchor: pos + 1 } });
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
  </script>
</body>
</html>
`;
}