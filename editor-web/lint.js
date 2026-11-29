// editor-web/lint.js
// فاحص الكود: أخطاء الصياغة الحقيقية + تحذيرات وتنبيهات من قواعد حقيقية على شجرة الكود (AST).
// مفيش قاعدة بتخمّن: كل قاعدة محافظة (الأفضل ما نطلعش تحذير عن إننا نطلع تحذير كاذب).
// lint(ts, content, lang) => [{ severity, code, line, col, endLine, endCol, args?, message? }]
// severity: 'error' | 'warning' | 'notice'

const MAX_ITEMS = 300;
const LONG_LINE = 160;

export function lint(ts, content, lang) {
  const kinds = { ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX, js: ts.ScriptKind.JS, jsx: ts.ScriptKind.JSX };
  const isTs = lang === 'ts' || lang === 'tsx';
  const sf = ts.createSourceFile('file.' + lang, content, ts.ScriptTarget.ESNext, true, kinds[lang] || ts.ScriptKind.TSX);
  const out = [];
  const K = ts.SyntaxKind;

  function pos(p) {
    const lc = sf.getLineAndCharacterOfPosition(Math.max(0, Math.min(p, content.length)));
    return { line: lc.line + 1, col: lc.character + 1 };
  }
  function addRange(severity, code, start, end, args, message) {
    if (out.length >= MAX_ITEMS) return;
    if (end <= start) end = start + 1;
    const a = pos(start);
    const b = pos(end);
    const item = { severity, code, line: a.line, col: a.col, endLine: b.line, endCol: b.col };
    if (args) item.args = args;
    if (message) item.message = message;
    out.push(item);
  }
  function add(severity, code, node, args) {
    addRange(severity, code, node.getStart(sf), node.getEnd(), args);
  }

  // ---- أخطاء الصياغة (حقيقية من المحلل نفسه) ----
  const parseDiags = sf.parseDiagnostics || [];
  if (parseDiags.length) {
    parseDiags.forEach((d) => {
      const start = typeof d.start === 'number' ? d.start : 0;
      const len = typeof d.length === 'number' && d.length > 0 ? d.length : 1;
      addRange('error', 'syntax', start, start + len, null, ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    });
    // الشجرة مش موثوقة مع وجود أخطاء صياغة: نكتفي بالأخطاء
    return sortItems(out);
  }

  // ---- مرور واحد على الشجرة ----
  const counts = Object.create(null);
  const decls = []; // { kind: 'import'|'var', name, node }
  const importModules = Object.create(null);
  let hasJsx = false;

  const isFn = (n) =>
    ts.isArrowFunction(n) || ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) ||
    ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n);

  function exported(node) {
    try {
      return (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;
    } catch (e) {
      return false;
    }
  }

  function bindingNames(name, acc) {
    if (ts.isIdentifier(name)) acc.push(name);
    else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
      name.elements.forEach((el) => {
        if (ts.isBindingElement(el)) bindingNames(el.name, acc);
      });
    }
    return acc;
  }

  function hookName(call) {
    const e = call.expression;
    if (ts.isIdentifier(e) && /^use[A-Z0-9]/.test(e.text)) return e.text;
    if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'React' &&
        /^use[A-Z0-9]/.test(e.name.text)) return e.name.text;
    return null;
  }

  function hookInCondition(call) {
    let child = call;
    let p = call.parent;
    while (p && !isFn(p) && p.kind !== K.SourceFile) {
      if (ts.isIfStatement(p) && child !== p.expression) return true;
      if (ts.isConditionalExpression(p) && child !== p.condition) return true;
      if ((ts.isForStatement(p) || ts.isForOfStatement(p) || ts.isForInStatement(p) ||
           ts.isWhileStatement(p) || ts.isDoStatement(p)) && child === p.statement) return true;
      if (ts.isCaseClause(p) || ts.isDefaultClause(p)) return true;
      if (ts.isBinaryExpression(p) && child === p.right &&
          (p.operatorToken.kind === K.AmpersandAmpersandToken || p.operatorToken.kind === K.BarBarToken ||
           p.operatorToken.kind === K.QuestionQuestionToken)) return true;
      child = p;
      p = p.parent;
    }
    return false;
  }

  function isJsxNode(n) {
    return n && (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n));
  }
  function jsxHasKey(n) {
    const opening = ts.isJsxElement(n) ? n.openingElement : n;
    if (!opening.attributes) return true; // fragment: لا نحكم
    return opening.attributes.properties.some(
      (a) => ts.isJsxSpreadAttribute(a) || (ts.isJsxAttribute(a) && a.name.text === 'key')
    );
  }
  function returnedJsx(fn) {
    const b = fn.body;
    if (!b) return null;
    let e = b;
    if (!ts.isBlock(b)) {
      while (ts.isParenthesizedExpression(e)) e = e.expression;
      return isJsxNode(e) ? e : null;
    }
    // نبحث عن return مباشر في أول مستوى
    for (const st of b.statements) {
      if (ts.isReturnStatement(st) && st.expression) {
        let r = st.expression;
        while (ts.isParenthesizedExpression(r)) r = r.expression;
        if (isJsxNode(r)) return r;
      }
    }
    return null;
  }

  function hasAwait(node) {
    let found = false;
    (function walk(n) {
      if (found) return;
      if (ts.isAwaitExpression(n) || (ts.isForOfStatement(n) && n.awaitModifier)) { found = true; return; }
      if (n !== node && isFn(n)) return;
      ts.forEachChild(n, walk);
    })(node);
    return found;
  }

  function checkStatements(list) {
    for (let i = 0; i < list.length - 1; i++) {
      const s = list[i];
      if (ts.isReturnStatement(s) || ts.isThrowStatement(s) || ts.isBreakStatement(s) || ts.isContinueStatement(s)) {
        for (let j = i + 1; j < list.length; j++) {
          const n = list[j];
          if (ts.isFunctionDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) ||
              ts.isEmptyStatement(n)) continue;
          add('warning', 'unreachable', n);
          return;
        }
        return;
      }
    }
  }

  function isNullish(n) {
    return n.kind === K.NullKeyword || (ts.isIdentifier(n) && n.text === 'undefined');
  }

  function visit(node) {
    if (ts.isIdentifier(node)) counts[node.text] = (counts[node.text] || 0) + 1;
    if (isJsxNode(node)) hasJsx = true;

    switch (node.kind) {
      case K.ImportDeclaration: {
        const spec = node.moduleSpecifier && node.moduleSpecifier.text;
        if (spec !== undefined) {
          if (importModules[spec]) add('warning', 'duplicateImport', node.moduleSpecifier, { name: spec });
          else importModules[spec] = true;
        }
        const clause = node.importClause;
        if (clause) {
          if (clause.name) decls.push({ kind: 'import', name: clause.name.text, node: clause.name });
          const nb = clause.namedBindings;
          if (nb) {
            if (ts.isNamespaceImport(nb)) decls.push({ kind: 'import', name: nb.name.text, node: nb.name });
            else nb.elements.forEach((el) => decls.push({ kind: 'import', name: el.name.text, node: el.name }));
          }
        }
        break;
      }
      case K.VariableDeclaration: {
        const list = node.parent;
        const stmt = list && list.parent;
        const skip =
          (stmt && (ts.isForOfStatement(stmt) || ts.isForInStatement(stmt))) ||
          (list && ts.isCatchClause(list)) ||
          exported(node);
        if (!skip) {
          bindingNames(node.name, []).forEach((id) => {
            if (!id.text.startsWith('_')) decls.push({ kind: 'var', name: id.text, node: id });
          });
        }
        break;
      }
      case K.VariableDeclarationList: {
        if (!(node.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) && !(node.flags & ts.NodeFlags.Using)) {
          addRange('notice', 'varKeyword', node.getStart(sf), node.getStart(sf) + 3);
        }
        break;
      }
      case K.FunctionDeclaration:
      case K.ClassDeclaration: {
        if (node.name && !exported(node) && !node.name.text.startsWith('_')) {
          decls.push({ kind: 'var', name: node.name.text, node: node.name });
        }
        break;
      }
      case K.DebuggerStatement:
        add('warning', 'debugger', node);
        break;
      case K.IfStatement:
      case K.WhileStatement:
      case K.DoStatement: {
        const e = node.expression;
        if (e && ts.isBinaryExpression(e) && e.operatorToken.kind === K.EqualsToken) add('warning', 'assignInCondition', e);
        break;
      }
      case K.ForStatement: {
        const c = node.condition;
        if (c && ts.isBinaryExpression(c) && c.operatorToken.kind === K.EqualsToken) add('warning', 'assignInCondition', c);
        break;
      }
      case K.ConditionalExpression: {
        const c = node.condition;
        if (ts.isBinaryExpression(c) && c.operatorToken.kind === K.EqualsToken) add('warning', 'assignInCondition', c);
        break;
      }
      case K.BinaryExpression: {
        const op = node.operatorToken.kind;
        const eq = op === K.EqualsEqualsToken || op === K.ExclamationEqualsToken;
        const seq = op === K.EqualsEqualsEqualsToken || op === K.ExclamationEqualsEqualsToken;
        if (eq || seq) {
          const nan = (n) => ts.isIdentifier(n) && n.text === 'NaN';
          if (nan(node.left) || nan(node.right)) add('warning', 'compareNaN', node);
          else if (eq && !isNullish(node.left) && !isNullish(node.right)) add('notice', 'looseEquality', node.operatorToken);
        }
        break;
      }
      case K.CallExpression: {
        const e = node.expression;
        const hn = hookName(node);
        if (hn && hookInCondition(node)) add('warning', 'hookInCondition', node.expression, { name: hn });
        if (hn === 'useEffect' && node.arguments.length === 1 &&
            (ts.isArrowFunction(node.arguments[0]) || ts.isFunctionExpression(node.arguments[0]))) {
          add('notice', 'effectNoDeps', node.expression);
        }
        if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'console' &&
            (e.name.text === 'log' || e.name.text === 'debug' || e.name.text === 'info')) {
          add('notice', 'consoleLog', e, { name: 'console.' + e.name.text });
        }
        if (ts.isPropertyAccessExpression(e) && e.name.text === 'map' && node.arguments.length > 0) {
          const cb = node.arguments[0];
          if (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) {
            const j = returnedJsx(cb);
            if (j && !jsxHasKey(j) && !ts.isJsxFragment(j)) add('warning', 'missingKey', j);
          }
        }
        break;
      }
      case K.ObjectLiteralExpression: {
        const seen = Object.create(null);
        node.properties.forEach((p) => {
          if (!(ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) || ts.isMethodDeclaration(p))) return;
          const nm = p.name;
          let key = null;
          if (ts.isIdentifier(nm) || ts.isStringLiteral(nm) || ts.isNumericLiteral(nm)) key = nm.text;
          if (key === null) return;
          if (seen[key]) add('warning', 'duplicateKey', nm, { name: key });
          else seen[key] = true;
        });
        break;
      }
      case K.SwitchStatement: {
        const seen = Object.create(null);
        node.caseBlock.clauses.forEach((c) => {
          if (!ts.isCaseClause(c)) return;
          const ex = c.expression;
          if (!(ts.isStringLiteral(ex) || ts.isNumericLiteral(ex))) return;
          const key = ex.kind + ':' + ex.text;
          if (seen[key]) add('warning', 'duplicateCase', ex, { name: ex.text });
          else seen[key] = true;
        });
        break;
      }
      case K.CaseClause:
      case K.DefaultClause:
        checkStatements(node.statements);
        break;
      case K.Block:
        checkStatements(node.statements);
        if (node.parent && ts.isCatchClause(node.parent) && node.statements.length === 0 &&
            content.slice(node.getStart(sf) + 1, node.getEnd() - 1).trim() === '') {
          add('notice', 'emptyCatch', node.parent);
        }
        break;
      case K.SourceFile:
        checkStatements(node.statements);
        break;
      case K.AnyKeyword:
        if (isTs) add('notice', 'anyType', node);
        break;
      case K.StringLiteral:
      case K.NoSubstitutionTemplateLiteral: {
        const t = node.text;
        if (/^http:\/\//i.test(t) && !/^http:\/\/(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0|\[::1\]|www\.w3\.org)/i.test(t)) {
          add('notice', 'insecureUrl', node);
        }
        break;
      }
      default:
        break;
    }

    if (isFn(node) && node.body && node.modifiers &&
        node.modifiers.some((m) => m.kind === K.AsyncKeyword) && !hasAwait(node.body)) {
      const anchor = node.name || node;
      addRange('notice', 'asyncNoAwait', anchor.getStart(sf), anchor.getStart(sf) + (node.name ? node.name.getWidth(sf) : 5));
    }

    ts.forEachChild(node, visit);
  }
  visit(sf);

  // ---- غير مستخدم ----
  decls.forEach((d) => {
    if (counts[d.name] !== 1) return;
    if (d.kind === 'import') {
      if (d.name === 'React' && hasJsx) return; // JSX كلاسيكي بيحتاج React
      add('warning', 'unusedImport', d.node, { name: d.name });
    } else {
      add('warning', 'unusedVar', d.node, { name: d.name });
    }
  });

  // ---- قواعد على النص (تعليقات وأسطر طويلة) ----
  const lines = content.split('\n');
  let offset = 0;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.length > LONG_LINE) addRange('notice', 'longLine', offset + LONG_LINE, offset + ln.length, { n: ln.length });
    const c = /(\/\/|\/\*|^\s*\*)\s*(TODO|FIXME|HACK|XXX)\b/.exec(ln);
    if (c) addRange('notice', 'todoComment', offset + c.index, offset + ln.length, { tag: c[2] });
    const ig = /(\/\/|\/\*)\s*(@ts-ignore|@ts-nocheck)/.exec(ln);
    if (ig) addRange('notice', 'tsIgnore', offset + ig.index, offset + ln.length, { name: ig[2] });
    offset += ln.length + 1;
  }

  return sortItems(out);
}

function sortItems(items) {
  items.sort((a, b) => a.line - b.line || a.col - b.col);
  return items;
}
