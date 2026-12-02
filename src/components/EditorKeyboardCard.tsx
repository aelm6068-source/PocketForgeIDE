// src/components/EditorKeyboardCard.tsx
// كارت في الإعدادات: اختيار كيبورد المحرر (كيبورد البرمجة / كيبورد الموبايل مع شريط رموز)
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, fonts, spacing, radius } from '../theme/colors';
import { useLanguage } from '../i18n/LanguageContext';
import { loadEditorPrefs, updateEditorPrefs } from '../screens/editor/editorPrefs';
import type { EditorKeyboardPref } from '../screens/editor/editorPrefsCore';

export default function EditorKeyboardCard() {
  const { t } = useLanguage();
  const [value, setValue] = useState<EditorKeyboardPref>('custom');

  useEffect(() => {
    loadEditorPrefs().then((p) => setValue(p.keyboard));
  }, []);

  const choose = (v: EditorKeyboardPref) => {
    setValue(v);
    updateEditorPrefs({ keyboard: v });
  };

  const options: { key: EditorKeyboardPref; title: string; desc: string }[] = [
    { key: 'custom', title: t('editor_settings_kb_custom'), desc: t('editor_settings_kb_custom_desc') },
    { key: 'native', title: t('editor_settings_kb_native'), desc: t('editor_settings_kb_native_desc') },
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('editor_settings_kb_title')}</Text>
      <Text style={styles.hint}>{t('editor_settings_kb_hint')}</Text>
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <TouchableOpacity
            key={opt.key}
            style={[styles.option, active && styles.optionActive]}
            onPress={() => choose(opt.key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.optTitle, active && styles.optTitleActive]}>{opt.title}</Text>
            <Text style={styles.optDesc}>{opt.desc}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.displaySemibold,
    fontSize: 17,
    marginBottom: spacing.xs,
  },
  hint: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11, marginBottom: spacing.sm },
  option: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: spacing.sm,
    gap: 4,
  },
  optionActive: { backgroundColor: colors.accentGlow, borderColor: colors.accent },
  optTitle: { color: colors.textMuted, fontFamily: fonts.uiSemibold, fontSize: 14 },
  optTitleActive: { color: colors.accent },
  optDesc: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 12, lineHeight: 18 },
});
