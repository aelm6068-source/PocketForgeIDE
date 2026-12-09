// src/components/docs/DocBlocks.tsx
// عرض عناصر التوثيق (عناوين، فقرات، قوايم، اقتباس، كود) بشكل مناسب للعربي (يمين لشمال) وبقراءة مريحة على التليفون.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import type { DocBlock, Inline } from '../../docs/docsMarkdown';

interface Props {
  block: DocBlock;
  onLink: (target: string) => void;
}

function Spans({ spans, base, onLink }: { spans: Inline[]; base: object; onLink: (t: string) => void }) {
  return (
    <Text style={base} selectable>
      {spans.map((s, i) => (
        <Text
          key={i}
          style={[s.bold && styles.bold, s.code && styles.inlineCode, s.link ? styles.link : null]}
          onPress={s.link ? () => onLink(s.link as string) : undefined}
        >
          {s.text}
        </Text>
      ))}
    </Text>
  );
}

function CodeBox({ code, lang }: { code: string; lang: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };
  return (
    <View style={styles.codeBox}>
      <View style={styles.codeHead}>
        <Text style={styles.codeLang}>{lang || 'code'}</Text>
        <TouchableOpacity onPress={() => void copy()} activeOpacity={0.7}>
          <Text style={styles.copyText}>{copied ? t('docs_copied') : t('docs_copy')}</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.code} selectable>
        {code}
      </Text>
    </View>
  );
}

export default function DocBlockView({ block, onLink }: Props) {
  switch (block.type) {
    case 'heading':
      return (
        <View style={block.level === 1 ? styles.h1Wrap : undefined}>
          <Spans spans={block.spans} base={block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3} onLink={onLink} />
        </View>
      );
    case 'p':
      return <Spans spans={block.spans} base={styles.p} onLink={onLink} />;
    case 'li':
      return (
        <View style={[styles.liRow, { marginRight: block.depth * 16 }]}>
          <Text style={styles.marker}>{block.marker}</Text>
          <View style={styles.liText}>
            <Spans spans={block.spans} base={styles.p} onLink={onLink} />
          </View>
        </View>
      );
    case 'quote':
      return (
        <View style={styles.quote}>
          <Spans spans={block.spans} base={styles.quoteText} onLink={onLink} />
        </View>
      );
    case 'code':
      return <CodeBox code={block.code} lang={block.lang} />;
    case 'rule':
      return <View style={styles.rule} />;
  }
}

const rtl = { textAlign: 'right' as const, writingDirection: 'rtl' as const };

const styles = StyleSheet.create({
  h1Wrap: { paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: spacing.xs },
  h1: { ...rtl, color: colors.text, fontFamily: fonts.uiBold, fontSize: 22, lineHeight: 34 },
  h2: { ...rtl, color: colors.text, fontFamily: fonts.uiBold, fontSize: 18, lineHeight: 28, marginTop: spacing.md },
  h3: { ...rtl, color: colors.accent, fontFamily: fonts.uiSemibold, fontSize: 15.5, lineHeight: 25, marginTop: spacing.sm },
  p: { ...rtl, color: colors.text, fontFamily: fonts.ui, fontSize: 14.5, lineHeight: 26 },
  bold: { fontFamily: fonts.uiBold },
  inlineCode: { fontFamily: fonts.code, fontSize: 12.5, color: colors.accent, backgroundColor: colors.surfaceElevated },
  link: { color: colors.accent, textDecorationLine: 'underline' },
  liRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm },
  marker: { color: colors.accent, fontFamily: fonts.uiSemibold, fontSize: 14.5, lineHeight: 26, minWidth: 20, textAlign: 'center' },
  liText: { flex: 1 },
  quote: {
    borderRightWidth: 3,
    borderRightColor: colors.warning,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: spacing.sm + 2,
  },
  quoteText: { ...rtl, color: colors.textMuted, fontFamily: fonts.ui, fontSize: 13.5, lineHeight: 24 },
  rule: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  codeBox: { backgroundColor: colors.background, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  codeHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surfaceElevated,
  },
  codeLang: { color: colors.textMuted, fontFamily: fonts.code, fontSize: 11 },
  copyText: { color: colors.accent, fontFamily: fonts.uiMedium, fontSize: 11.5 },
  code: { color: colors.text, fontFamily: fonts.code, fontSize: 12, lineHeight: 18, padding: spacing.sm, textAlign: 'left', writingDirection: 'ltr' },
});
