// src/screens/editor/EditorActionsMenu.tsx
// قائمة أدوات التحرير: تعليق، تكرار/حذف/نقل سطر، مسافات بادئة، حجم الخط
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import { MIN_FONT, MAX_FONT } from './editorPrefsCore';

interface Props {
  visible: boolean;
  fontSize: number;
  onRun: (command: string) => void;
  onFontSize: (n: number) => void;
  wrapped: boolean;
  searchActive: boolean;
  onToggleWrap: () => void;
  onToggleSearch: () => void;
  onClose: () => void;
}

const ITEMS: Array<{ cmd: string; icon: string; key: string }> = [
  { cmd: 'toggleComment', icon: 'chatbox-ellipses-outline', key: 'editor_act_comment' },
  { cmd: 'duplicateLine', icon: 'copy-outline', key: 'editor_act_duplicate' },
  { cmd: 'deleteLine', icon: 'trash-outline', key: 'editor_act_delete' },
  { cmd: 'moveLineUp', icon: 'arrow-up-outline', key: 'editor_act_moveUp' },
  { cmd: 'moveLineDown', icon: 'arrow-down-outline', key: 'editor_act_moveDown' },
  { cmd: 'indentMore', icon: 'arrow-forward-outline', key: 'editor_act_indent' },
  { cmd: 'indentLess', icon: 'arrow-back-outline', key: 'editor_act_outdent' },
  { cmd: 'indentAll', icon: 'reorder-three-outline', key: 'editor_act_indentAll' },
  { cmd: 'selectLine', icon: 'remove-outline', key: 'editor_act_selectLine' },
];

export default function EditorActionsMenu({
  visible, fontSize, onRun, onFontSize, wrapped, searchActive, onToggleWrap, onToggleSearch, onClose,
}: Props) {
  const { t } = useLanguage();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('editor_actions_title')}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.7}
            onPress={() => {
              onClose();
              onToggleSearch();
            }}
          >
            <Ionicons name="search" size={18} color={searchActive ? colors.accent : colors.text} />
            <Text style={styles.rowText}>{t('editor_act_search' as any)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onToggleWrap}>
            <Ionicons name="return-down-forward-outline" size={18} color={wrapped ? colors.accent : colors.text} />
            <Text style={[styles.rowText, { flex: 1 }]}>{t('editor_act_wrap' as any)}</Text>
            <Ionicons
              name={wrapped ? 'checkmark-circle' : 'ellipse-outline'}
              size={18}
              color={wrapped ? colors.accent : colors.textMuted}
            />
          </TouchableOpacity>

          <View style={styles.fontRow}>
            <Text style={styles.label}>{t('editor_act_fontSize')}</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={[styles.stepBtn, fontSize <= MIN_FONT && styles.disabled]}
                disabled={fontSize <= MIN_FONT}
                onPress={() => onFontSize(fontSize - 1)}
              >
                <Ionicons name="remove" size={18} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.fontValue}>{fontSize}</Text>
              <TouchableOpacity
                style={[styles.stepBtn, fontSize >= MAX_FONT && styles.disabled]}
                disabled={fontSize >= MAX_FONT}
                onPress={() => onFontSize(fontSize + 1)}
              >
                <Ionicons name="add" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          {ITEMS.map((it) => (
            <TouchableOpacity
              key={it.cmd}
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => {
                onClose();
                onRun(it.cmd);
              }}
            >
              <Ionicons name={it.icon as any} size={18} color={colors.accent} />
              <Text style={styles.rowText}>{t(it.key as any)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { color: colors.text, fontSize: 15, fontFamily: fonts.uiSemibold },
  fontRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.ui },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  fontValue: { color: colors.text, fontSize: 15, fontFamily: fonts.uiSemibold, minWidth: 24, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  rowText: { color: colors.text, fontSize: 14, fontFamily: fonts.ui },
});
