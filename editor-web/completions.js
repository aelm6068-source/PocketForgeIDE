// editor-web/completions.js
// إكمال الكود (TS/JS): قوالب جاهزة، مكونات React Native وخصائصها، مسارات الاستيراد،
// ورموز من ملفات المشروع مع استيراد تلقائي. كله محلي وبدون إنترنت.
// الدوال النقية هنا قابلة للاختبار في Node بدون CodeMirror.

// ---------- قوالب ----------
export const SNIPPETS = [
  { label: 'useState', detail: 'React hook', template: 'const [${state}, set${State}] = useState(${initial});' },
  { label: 'useEffect', detail: 'React hook', template: 'useEffect(() => {\n  ${}\n}, [${}]);' },
  { label: 'useRef', detail: 'React hook', template: 'const ${ref} = useRef(${null});' },
  { label: 'useCallback', detail: 'React hook', template: 'const ${fn} = useCallback(() => {\n  ${}\n}, [${}]);' },
  { label: 'useMemo', detail: 'React hook', template: 'const ${value} = useMemo(() => {\n  return ${};\n}, [${}]);' },
  { label: 'useContext', detail: 'React hook', template: 'const ${value} = useContext(${Context});' },
  {
    label: 'rnc', detail: 'React Native component',
    template:
      "import React from 'react';\nimport { View, Text, StyleSheet } from 'react-native';\n\nexport default function ${Name}() {\n  return (\n    <View style={styles.container}>\n      <Text>${Name}</Text>\n    </View>\n  );\n}\n\nconst styles = StyleSheet.create({\n  container: {\n    flex: 1,\n  },\n});\n",
  },
  { label: 'StyleSheet.create', detail: 'React Native', template: 'const styles = StyleSheet.create({\n  ${container}: {\n    ${flex}: 1,\n  },\n});' },
  { label: 'fn', detail: 'function', template: 'function ${name}(${}) {\n  ${}\n}' },
  { label: 'afn', detail: 'async function', template: 'async function ${name}(${}) {\n  ${}\n}' },
  { label: 'arrow', detail: 'arrow function', template: 'const ${name} = (${}) => {\n  ${}\n};' },
  { label: 'trycatch', detail: 'try / catch', template: 'try {\n  ${}\n} catch (error) {\n  ${console.warn(error);}\n}' },
  { label: 'forof', detail: 'for...of', template: 'for (const ${item} of ${items}) {\n  ${}\n}' },
  { label: 'map', detail: 'array map', template: '${items}.map((${item}) => ${})' },
  { label: 'ifelse', detail: 'if / else', template: 'if (${condition}) {\n  ${}\n} else {\n  ${}\n}' },
  { label: 'switch', detail: 'switch', template: 'switch (${value}) {\n  case ${1}:\n    ${}\n    break;\n  default:\n    break;\n}' },
  { label: 'fetchjson', detail: 'fetch + json', template: 'const response = await fetch(${url});\nconst data = await response.json();' },
  { label: 'imp', detail: 'import', template: "import { ${} } from '${module}';" },
];
export const TS_SNIPPETS = [
  { label: 'interface', detail: 'TypeScript', template: 'interface ${Name} {\n  ${prop}: ${string};\n}' },
  { label: 'type', detail: 'TypeScript', template: 'type ${Name} = ${};' },
];

// ---------- مكونات React Native وخصائصها ----------
const STR = 's'; // خاصية بقيمة نصية
const EXP = 'e'; // خاصية بقيمة تعبير
const p = (name, kind) => ({ name, kind: kind || EXP });
export const RN_COMPONENTS = {
  View: [p('style'), p('onLayout'), p('pointerEvents', STR), p('testID', STR), p('accessibilityLabel', STR)],
  Text: [p('style'), p('numberOfLines'), p('onPress'), p('ellipsizeMode', STR), p('selectable'), p('testID', STR)],
  Image: [p('source'), p('style'), p('resizeMode', STR), p('onLoad'), p('onError'), p('testID', STR)],
  TextInput: [p('value'), p('onChangeText'), p('placeholder', STR), p('placeholderTextColor', STR), p('secureTextEntry'),
    p('keyboardType', STR), p('multiline'), p('autoCapitalize', STR), p('onSubmitEditing'), p('style'), p('editable'), p('maxLength')],
  TouchableOpacity: [p('onPress'), p('onLongPress'), p('disabled'), p('activeOpacity'), p('style')],
  Pressable: [p('onPress'), p('onLongPress'), p('disabled'), p('style')],
  Button: [p('title', STR), p('onPress'), p('color', STR), p('disabled')],
  ScrollView: [p('contentContainerStyle'), p('horizontal'), p('showsVerticalScrollIndicator'), p('keyboardShouldPersistTaps', STR), p('onScroll'), p('style')],
  FlatList: [p('data'), p('renderItem'), p('keyExtractor'), p('ListEmptyComponent'), p('ListHeaderComponent'), p('numColumns'), p('horizontal'), p('onEndReached'), p('style')],
  Switch: [p('value'), p('onValueChange'), p('trackColor'), p('thumbColor', STR), p('disabled')],
  ActivityIndicator: [p('size', STR), p('color', STR), p('animating')],
  Modal: [p('visible'), p('transparent'), p('animationType', STR), p('onRequestClose')],
  SafeAreaView: [p('style')],
  StatusBar: [p('barStyle', STR), p('hidden'), p('backgroundColor', STR)],
};
export const RN_COMPONENT_NAMES = [
  'View', 'Text', 'Image', 'ScrollView', 'FlatList', 'SectionList', 'TextInput', 'TouchableOpacity', 'Pressable',
  'Button', 'Switch', 'ActivityIndicator', 'Modal', 'SafeAreaView', 'StatusBar', 'StyleSheet', 'Dimensions',
  'Platform', 'Alert', 'Animated', 'Keyboard', 'Linking', 'useWindowDimensions',
];

// هل المؤشر جوا وسم JSX مفتوح لمكوّن معروف؟ بيرجّع { tag, prefix } أو null
export function jsxTagContext(before) {
  const tail = before.length > 800 ? before.slice(before.length - 800) : before;
  const re = /<([A-Z][A-Za-z0-9]*)(?=[\s])/g;
  let m;
  const cands = [];
  while ((m = re.exec(tail))) cands.push({ tag: m[1], at: m.index + m[0].length });
  for (let i = cands.length - 1; i >= 0; i--) {
    const c = cands[i];
    const rest = tail.slice(c.at);
    let depth = 0;
    let quote = null;
    let closed = false;
    for (let k = 0; k < rest.length; k++) {
      const ch = rest[k];
      if (quote) { if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === '>' && depth === 0) { closed = true; break; }
    }
    if (closed) return null; // أقرب وسم مقفول
    if (quote || depth > 0) return null; // جوا نص أو تعبير
    const pm = /([A-Za-z][\w-]*)?$/.exec(rest);
    const prefix = pm && pm[1] ? pm[1] : '';
    const beforePrefix = rest.slice(0, rest.length - prefix.length);
    if (!/\s$/.test(beforePrefix)) return null; // لسه بنكتب اسم المكوّن
    if (!RN_COMPONENTS[c.tag]) return null;
    return { tag: c.tag, prefix };
  }
  return null;
}

// ---------- مسارات الاستيراد ----------
// السطر قبل المؤشر: هل إحنا جوا نص مسار استيراد؟ بيرجّع { typed } أو null
export function importStringContext(lineBefore) {
  const m = /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"])([^'"]*)$/.exec(lineBefore);
  return m ? { typed: m[2] } : null;
}

const CODE_EXT = /\.(tsx?|jsx?|mjs|cjs)$/i;

// مسار نسبي لاستيراد ملف من ملف تاني (من غير الامتداد)
export function relativeImport(fromPath, toPath) {
  const from = fromPath.split('/').slice(0, -1);
  let to = toPath.replace(CODE_EXT, '').split('/');
  if (to[to.length - 1] === 'index' && to.length > 1) {
    const folder = to.slice(0, -1);
    const sameDir = folder.length === from.length && folder.every((x, i) => x === from[i]);
    if (!sameDir) to = folder;
  }
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const ups = from.length - i;
  const rest = to.slice(i).join('/');
  return (ups === 0 ? './' : '../'.repeat(ups)) + rest;
}

// ---------- استيراد تلقائي ----------
function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// بيحسب التعديل اللازم على النص لاستيراد name من rel. بيرجّع null لو مستورد بالفعل.
export function buildImportEdit(text, name, rel, isDefault) {
  const nameRe = new RegExp('(^|[^\\w$])' + esc(name) + '([^\\w$]|$)');
  const importRe = /^[ \t]*import\b[\s\S]*?\bfrom\s*(['"])([^'"]+)\1[ \t]*;?|^[ \t]*import\s*(['"])([^'"]+)\3[ \t]*;?/gm;
  let m;
  let lastEnd = -1;
  while ((m = importRe.exec(text))) {
    lastEnd = m.index + m[0].length;
    const mod = m[2] || m[4];
    if (mod === rel && nameRe.test(m[0].replace(/\bfrom\s*(['"])[^'"]+\1/, ''))) return null;
    if (!isDefault && mod === rel) {
      const br = /\{([^}]*)\}/.exec(m[0]);
      if (br) {
        const braceStart = m.index + m[0].indexOf(br[0]);
        const inner = br[1];
        const cleaned = inner.replace(/\s+$/, '').replace(/,$/, '');
        const insertInner = cleaned.trim() ? cleaned + ', ' + name + ' ' : ' ' + name + ' ';
        return { from: braceStart + 1, to: braceStart + 1 + inner.length, insert: insertInner.startsWith(' ') ? insertInner : ' ' + insertInner };
      }
    }
  }
  const line = isDefault ? "import " + name + " from '" + rel + "';" : "import { " + name + " } from '" + rel + "';";
  if (lastEnd >= 0) return { from: lastEnd, to: lastEnd, insert: '\n' + line };
  return { from: 0, to: 0, insert: line + '\n' };
}

// الأسماء المستوردة فعلًا في الملف (عشان مانقترحهاش تاني من فهرس المشروع)
export function importedNames(text) {
  const names = new Set();
  const re = /^[ \t]*import\b([\s\S]*?)\bfrom\s*(['"])[^'"]+\2/gm;
  let m;
  while ((m = re.exec(text))) {
    const ids = m[1].match(/[A-Za-z_$][\w$]*/g) || [];
    ids.forEach((n) => { if (n !== 'type' && n !== 'as') names.add(n); });
  }
  return names;
}

// ---------- مصادر CodeMirror ----------
// deps: { snippetCompletion, syntaxTree, getIndex, getPath, isTs }
export function makeSources(deps) {
  const { snippetCompletion, syntaxTree, getIndex, getPath, isTs } = deps;

  const inSkippedNode = (state, pos) => {
    const n = syntaxTree(state).resolveInner(pos, -1).name;
    return n === 'LineComment' || n === 'BlockComment' || n === 'String' || n === 'TemplateString' || n === 'RegExp';
  };

  const snippetOptions = () =>
    SNIPPETS.concat(isTs() ? TS_SNIPPETS : []).map((s) =>
      snippetCompletion(s.template, { label: s.label, detail: s.detail, type: 'keyword', boost: 2 })
    );
  let cachedSnippets = null;
  let cachedFor = null;

  // 1) قوالب + أسماء React Native + رموز المشروع (استيراد تلقائي)
  const symbols = (context) => {
    const word = context.matchBefore(/[\w$]+/);
    if (!word || (word.from === word.to && !context.explicit)) return null;
    if (word.text.length < 2 && !context.explicit) return null;
    const prev = context.state.sliceDoc(Math.max(0, word.from - 1), word.from);
    if (prev === '.') return null;
    if (inSkippedNode(context.state, context.pos)) return null;
    const lineBefore = context.state.doc.lineAt(context.pos).text.slice(0, context.pos - context.state.doc.lineAt(context.pos).from);
    if (importStringContext(lineBefore)) return null;

    if (cachedFor !== isTs()) { cachedSnippets = snippetOptions(); cachedFor = isTs(); }
    const options = cachedSnippets.slice();

    RN_COMPONENT_NAMES.forEach((n) => options.push({ label: n, type: 'class', detail: 'react-native', boost: 0 }));

    const index = getIndex();
    const here = getPath();
    const docText = context.state.doc.toString();
    const seen = Object.create(null);
    const already = importedNames(docText);
    (index.files || []).forEach((f) => {
      if (f.path === here) return;
      const rel = relativeImport(here || 'App.tsx', f.path);
      (f.exports || []).forEach((e) => {
        const name = e[0];
        if (already.has(name) || seen[name + '@' + rel]) return;
        seen[name + '@' + rel] = true;
        options.push({
          label: name, type: e[1] || 'variable', detail: rel, boost: 1,
          apply: (view, completion, from, to) => {
            const edit = buildImportEdit(view.state.doc.toString(), name, rel, false);
            const changes = [{ from, to, insert: name }];
            if (edit) changes.push(edit);
            view.dispatch({ changes, userEvent: 'input.complete' });
          },
        });
      });
      if (f.def && !already.has(f.def)) {
        options.push({
          label: f.def, type: 'class', detail: rel + ' (default)', boost: 1,
          apply: (view, completion, from, to) => {
            const edit = buildImportEdit(view.state.doc.toString(), f.def, rel, true);
            const changes = [{ from, to, insert: f.def }];
            if (edit) changes.push(edit);
            view.dispatch({ changes, userEvent: 'input.complete' });
          },
        });
      }
    });
    return { from: word.from, options, validFor: /^[\w$]*$/ };
  };

  // 2) مسارات الاستيراد وأسماء المكتبات
  const importPaths = (context) => {
    const line = context.state.doc.lineAt(context.pos);
    const before = line.text.slice(0, context.pos - line.from);
    const ctx = importStringContext(before);
    if (!ctx) return null;
    const typed = ctx.typed;
    const from = context.pos - typed.length;
    const index = getIndex();
    const here = getPath() || 'App.tsx';
    const options = [];
    if (typed === '' || typed.startsWith('.')) {
      (index.files || []).forEach((f) => {
        if (f.path === here) return;
        options.push({ label: relativeImport(here, f.path), type: 'file', detail: f.path });
      });
    }
    if (!typed.startsWith('.')) {
      (index.packages || []).forEach((n) => options.push({ label: n, type: 'namespace', detail: 'package.json' }));
    }
    if (!options.length) return null;
    return { from, options, validFor: /^[^'"]*$/ };
  };

  // 3) خصائص مكونات React Native داخل وسم JSX
  const jsxProps = (context) => {
    const before = context.state.sliceDoc(Math.max(0, context.pos - 800), context.pos);
    const ctx = jsxTagContext(before);
    if (!ctx) return null;
    if (inSkippedNode(context.state, context.pos)) return null;
    const options = RN_COMPONENTS[ctx.tag].map((pr) =>
      snippetCompletion(pr.kind === STR ? pr.name + '="${}"' : pr.name + '={${}}', {
        label: pr.name, type: 'property', detail: ctx.tag, boost: 3,
      })
    );
    return { from: context.pos - ctx.prefix.length, options, validFor: /^[\w-]*$/ };
  };

  return [importPaths, jsxProps, symbols];
}
