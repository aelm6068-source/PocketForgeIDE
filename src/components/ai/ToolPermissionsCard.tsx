// src/components/ai/ToolPermissionsCard.tsx
// كارت أذونات الأدوات في إعداد الذكاء الاصطناعي: لكل تصنيف (مقفول / اسأل / تلقائي).
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { toolPrefsStore, useToolPrefs } from '../../ai/toolPrefs';
import { CATEGORIES, ONLINE_CATEGORIES, PERMISSIONS, type ToolCategory } from '../../ai/toolRegistry';

// التصنيفات الي ليها أدوات فعلًا دلوقتي. الباقي بيظهر "قريبًا" ومتعطّل.
const AVAILABLE: ReadonlySet<ToolCategory> = new Set<ToolCategory>(['files', 'terminal', 'connectors', 'icons', 'libs']);

export default function ToolPermissionsCard() {
  const { t } = useLanguage();
  const prefs = useToolPrefs();
  const tr = (k: string) => t(k as TranslationKey);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('tool_perms_title')}</Text>
      <Text style={styles.intro}>{t('tool_perms_intro')}</Text>
      {CATEGORIES.map((c) => {
        const on = AVAILABLE.has(c);
        return (
          <View key={c} style={[styles.row, !on && styles.rowOff]}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>{tr('tool_cat_' + c)}</Text>
              {ONLINE_CATEGORIES.has(c) ? <Text style={styles.badge}>{t('tool_online_badge')}</Text> : null}
              {!on ? <Text style={styles.badge}>{t('tool_soon')}</Text> : null}
            </View>
            <View style={styles.chips}>
              {PERMISSIONS.map((p) => {
                const sel = prefs[c] === p;
                return (
                  <TouchableOpacity
                    key={p}
                    disabled={!on}
                    style={[styles.chip, sel && styles.chipOn]}
                    onPress={() => toolPrefsStore.set(c, p)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.chipText, sel && styles.chipTextOn]}>{tr('tool_perm_' + p)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      })}
      <Text style={styles.legend}>{t('tool_perm_legend')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  title: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 14 },
  intro: { color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, marginTop: spacing.xs, marginBottom: spacing.sm },
  row: { paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  rowOff: { opacity: 0.5 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  label: { color: colors.text, fontFamily: fonts.uiMedium, fontSize: 13 },
  badge: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11 },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  chipText: { color: colors.textMuted, fontFamily: fonts.uiMedium, fontSize: 12 },
  chipTextOn: { color: colors.text },
  legend: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11, lineHeight: 17, marginTop: spacing.sm },
});
