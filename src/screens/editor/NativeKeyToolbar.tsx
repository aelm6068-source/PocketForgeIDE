// src/screens/editor/NativeKeyToolbar.tsx
// شريط رموز فوق كيبورد الموبايل العادي (بيتحرك مع الكيبورد)
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Keyboard, type ViewInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import type { KeyboardCommand } from './CodingKeyboard';

interface Props {
  barRef: React.RefObject<ViewInstance | null>;
  onInsertText: (text: string) => void;
  onInsertPair: (open: string, close: string) => void;
  onCommand: (command: KeyboardCommand) => void;
  onSwitchToCustom: () => void;
}

const PAIRS: [string, string][] = [
  ['(', ')'], ['{', '}'], ['[', ']'], ['"', '"'], ["'", "'"], ['`', '`'], ['<', '>'],
];
const SINGLES = [
  ';', ':', ',', '.', '=', '=>', '+', '-', '_', '!', '?', '&', '|', '/', '\\', '%', '*', '$', '#', '@', '~', '^',
];

export default function NativeKeyToolbar({ barRef, onInsertText, onInsertPair, onCommand, onSwitchToCustom }: Props) {
  const { t } = useLanguage();

  return (
    <View ref={barRef} collapsable={false} style={styles.container}>
      <TouchableOpacity
        style={styles.modeBtn}
        onPress={onSwitchToCustom}
        activeOpacity={0.7}
        accessibilityLabel={t('editor_keyboard_coding')}
      >
        <Ionicons name="code-slash-outline" size={18} color={colors.accent} />
      </TouchableOpacity>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <TouchableOpacity style={[styles.key, styles.keyWide]} onPress={() => onCommand('tab')} activeOpacity={0.6}>
          <Text style={styles.keyText}>Tab</Text>
        </TouchableOpacity>
        {PAIRS.map(([o, c]) => (
          <TouchableOpacity key={o + c} style={styles.key} onPress={() => onInsertPair(o, c)} activeOpacity={0.6}>
            <Text style={styles.keyText}>{o + c}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.key} onPress={() => onCommand('arrowLeft')} activeOpacity={0.6}>
          <Ionicons name="chevron-back" size={16} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.key} onPress={() => onCommand('arrowRight')} activeOpacity={0.6}>
          <Ionicons name="chevron-forward" size={16} color={colors.text} />
        </TouchableOpacity>
        {SINGLES.map((s) => (
          <TouchableOpacity key={s} style={styles.key} onPress={() => onInsertText(s)} activeOpacity={0.6}>
            <Text style={styles.keyText}>{s}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TouchableOpacity style={styles.hideBtn} onPress={() => Keyboard.dismiss()} activeOpacity={0.7}>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 6,
  },
  modeBtn: {
    width: 44,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  scrollContent: { gap: 6, alignItems: 'center', paddingHorizontal: 2 },
  key: {
    minWidth: 40,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyWide: { minWidth: 52 },
  keyText: {
    color: colors.accent,
    fontFamily: fonts.uiSemibold,
    fontSize: 16,
  },
  hideBtn: {
    width: 36,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
