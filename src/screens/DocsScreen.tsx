// src/screens/DocsScreen.tsx
// تاب "توثيق التطبيق": قايمة بالأقسام + بحث، وفتح القسم للقراءة. بيشتغل من غير إنترنت (المحتوى متضمّن في التطبيق).
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, BackHandler, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, radius } from '../theme/colors';
import { useLanguage } from '../i18n/LanguageContext';
import { DOCS_AR, type DocEntry } from '../docs/docsData';
import { internalDocTarget, parseDoc } from '../docs/docsMarkdown';
import { searchDocs } from '../docs/docsSearch';
import DocBlockView from '../components/docs/DocBlocks';

const fill = (s: string, n: number): string => s.split('{n}').join(String(n));

export default function DocsScreen() {
  const { t, language } = useLanguage();
  const docs: DocEntry[] = DOCS_AR;
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const listRef = useRef<FlatList<any>>(null);

  const opened = useMemo(() => docs.find((d) => d.id === openId) ?? null, [docs, openId]);
  const blocks = useMemo(() => (opened ? parseDoc(opened.body) : []), [opened]);
  const hits = useMemo(() => (query.trim() ? searchDocs(docs, query) : null), [docs, query]);

  // زرار الرجوع في أندرويد: من القراءة للقايمة بدل ما يخرج من التطبيق
  useFocusEffect(
    useCallback(() => {
      if (!openId) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setOpenId(null);
        return true;
      });
      return () => sub.remove();
    }, [openId])
  );

  const open = (id: string) => {
    setOpenId(id);
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }));
  };
  const onLink = (target: string) => {
    const file = internalDocTarget(target);
    if (file) {
      const hit = docs.find((d) => d.file === file);
      if (hit) open(hit.id);
      return;
    }
    if (/^https:\/\//i.test(target)) void Linking.openURL(target);
  };

  if (opened) {
    const i = docs.findIndex((d) => d.id === opened.id);
    const prev = i > 0 ? docs[i - 1] : null;
    const next = i < docs.length - 1 ? docs[i + 1] : null;
    return (
      <View style={styles.container}>
        <View style={styles.readerBar}>
          <TouchableOpacity onPress={() => setOpenId(null)} style={styles.backBtn} activeOpacity={0.7}>
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
            <Text style={styles.backText}>{t('docs_back')}</Text>
          </TouchableOpacity>
          <Text style={styles.readerTitle} numberOfLines={1}>
            {opened.title}
          </Text>
        </View>
        <FlatList
          ref={listRef}
          data={blocks}
          keyExtractor={(_, idx) => String(idx)}
          renderItem={({ item }) => <DocBlockView block={item} onLink={onLink} />}
          contentContainerStyle={styles.reader}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          initialNumToRender={20}
          windowSize={9}
          ListFooterComponent={
            <View style={styles.pager}>
              {next ? (
                <TouchableOpacity style={styles.pagerBtn} onPress={() => open(next.id)} activeOpacity={0.7}>
                  <Text style={styles.pagerLabel}>{t('docs_next')}</Text>
                  <Text style={styles.pagerTitle} numberOfLines={1}>
                    {next.title}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.pagerBtn} />
              )}
              {prev ? (
                <TouchableOpacity style={styles.pagerBtn} onPress={() => open(prev.id)} activeOpacity={0.7}>
                  <Text style={styles.pagerLabel}>{t('docs_prev')}</Text>
                  <Text style={styles.pagerTitle} numberOfLines={1}>
                    {prev.title}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.pagerBtn} />
              )}
            </View>
          }
        />
      </View>
    );
  }

  const rows = hits ?? docs.map((d) => ({ id: d.id, title: d.title, snippet: '', score: 0 }));
  return (
    <View style={styles.container}>
      <View style={styles.topbar}>
        <Text style={styles.title}>{t('docs_title')}</Text>
        <Text style={styles.subtitle}>{t('docs_subtitle')}</Text>
        {language !== 'ar' ? <Text style={styles.note}>{t('docs_lang_note')}</Text> : null}
      </View>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.textFaint} />
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder={t('docs_search_ph')}
          placeholderTextColor={colors.textFaint}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} activeOpacity={0.7}>
            <Text style={styles.clear}>{t('docs_clear')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {hits ? <Text style={styles.count}>{hits.length ? fill(t('docs_results_n'), hits.length) : t('docs_no_results')}</Text> : null}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => (
          <TouchableOpacity style={styles.row} onPress={() => open(item.id)} activeOpacity={0.75}>
            <Ionicons name="chevron-back" size={18} color={colors.textFaint} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{hits ? item.title : `${index + 1}. ${item.title}`}</Text>
              {item.snippet ? (
                <Text style={styles.rowSnippet} numberOfLines={2}>
                  {item.snippet}
                </Text>
              ) : null}
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const rtl = { textAlign: 'right' as const, writingDirection: 'rtl' as const };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topbar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  title: { ...rtl, color: colors.text, fontFamily: fonts.display, fontSize: 22 },
  subtitle: { ...rtl, color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12.5, marginTop: 2 },
  note: { ...rtl, color: colors.warning, fontFamily: fonts.ui, fontSize: 12, marginTop: 4 },
  searchRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  search: { ...rtl, flex: 1, color: colors.text, fontFamily: fonts.ui, fontSize: 14, paddingVertical: spacing.sm },
  clear: { color: colors.accent, fontFamily: fonts.uiMedium, fontSize: 12.5 },
  count: { ...rtl, color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12, marginHorizontal: spacing.lg, marginTop: spacing.sm },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  rowText: { flex: 1 },
  rowTitle: { ...rtl, color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 14.5 },
  rowSnippet: { ...rtl, color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12.5, lineHeight: 20, marginTop: 2 },
  readerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: spacing.xs },
  backText: { color: colors.text, fontFamily: fonts.uiMedium, fontSize: 13 },
  readerTitle: { ...rtl, flex: 1, color: colors.textMuted, fontFamily: fonts.uiMedium, fontSize: 13 },
  reader: { padding: spacing.lg, paddingBottom: spacing.xxl },
  pager: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  pagerBtn: { flex: 1, padding: spacing.sm + 2, borderRadius: radius.md },
  pagerLabel: { ...rtl, color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11.5 },
  pagerTitle: { ...rtl, color: colors.accent, fontFamily: fonts.uiSemibold, fontSize: 13 },
});
