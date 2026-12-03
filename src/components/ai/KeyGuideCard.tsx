// src/components/ai/KeyGuideCard.tsx
// كارت قابل للطي: خطوات الحصول على مفتاح المزوّد المختار + حدوده + تنبيهات.
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import type { ProviderId } from '../../ai/providers';
import { KEY_GUIDES } from '../../ai/keyGuides';

interface Props {
  provider: ProviderId;
}

export default function KeyGuideCard({ provider }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const guide = KEY_GUIDES[provider];
  if (!guide) return null;
  const tr = (k: string) => t(k as TranslationKey);
  const kindKey = ('ai_guide_kind_' + guide.kind) as TranslationKey;

  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.header} onPress={() => setOpen((v) => !v)} activeOpacity={0.7}>
        <Ionicons name="help-circle-outline" size={18} color={colors.accent} />
        <Text style={styles.headerText}>{t('ai_guide_toggle')}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </TouchableOpacity>

      {open ? (
        <View style={styles.body}>
          <Text style={[styles.kind, guide.kind === 'free' ? styles.kindFree : styles.kindWarn]}>{t(kindKey)}</Text>

          <Text style={styles.section}>{t('ai_guide_steps')}</Text>
          {guide.steps.map((k, i) => (
            <View key={k} style={styles.stepRow}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={styles.stepText}>{tr(k)}</Text>
            </View>
          ))}

          <Text style={styles.section}>{t('ai_guide_notes')}</Text>
          {guide.notes.map((k) => (
            <Text key={k} style={[styles.note, guide.warnNotes.includes(k) && styles.noteWarn]}>
              {'• '}
              {tr(k)}
            </Text>
          ))}

          {guide.limitsUrl ? (
            <TouchableOpacity onPress={() => void Linking.openURL(guide.limitsUrl as string)} activeOpacity={0.7}>
              <Text style={styles.link}>{t('ai_guide_limits_link')}</Text>
            </TouchableOpacity>
          ) : null}

          <Text style={styles.disclaimer}>{t('ai_guide_disclaimer')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  headerText: { flex: 1, color: colors.text, fontFamily: fonts.uiMedium, fontSize: 13 },
  body: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  kind: { fontFamily: fonts.uiSemibold, fontSize: 12.5, marginBottom: spacing.xs },
  kindFree: { color: colors.success },
  kindWarn: { color: colors.warning },
  section: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 12.5, marginTop: spacing.sm, marginBottom: spacing.xs },
  stepRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
  stepNum: { color: colors.accent, fontFamily: fonts.uiSemibold, fontSize: 12.5, width: 16 },
  stepText: { flex: 1, color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12.5, lineHeight: 20 },
  note: { color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, marginBottom: spacing.xs },
  noteWarn: { color: colors.warning },
  link: { color: colors.accent, fontFamily: fonts.uiMedium, fontSize: 12.5, marginTop: spacing.sm },
  disclaimer: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11, lineHeight: 17, marginTop: spacing.sm },
});
