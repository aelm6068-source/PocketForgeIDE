// src/screens/editor/EditorFilePicker.tsx
// "فتح ملف" من جوا المحرر: بحث بالاسم، والملفات الأحدث فوق، والفتح كتاب جديد
import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { FileIconBadge } from '../../theme/fileIcons';
import { isImageFile } from '../../theme/defaultAssets';
import { useLanguage } from '../../i18n/LanguageContext';
import { buildFilePath, type ProjectFile } from './useEditorFile';
import { filterPicker, type PickerItem } from './editorPickerCore';

interface Props {
  visible: boolean;
  projectFiles: ProjectFile[];
  openIds: string[];
  recentIds: string[];
  onPick: (fileId: string) => void;
  onClose: () => void;
}

export default function EditorFilePicker({ visible, projectFiles, openIds, recentIds, onPick, onClose }: Props) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  const items: PickerItem[] = useMemo(
    () =>
      projectFiles
        .filter((f) => f.type === 'file' && !isImageFile(f.name))
        .map((f) => ({ id: f.id, name: f.name, path: buildFilePath(f.id, projectFiles) })),
    [projectFiles]
  );
  const shown = useMemo(() => filterPicker(items, query, recentIds), [items, query, recentIds]);

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('editor_picker_title')}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder={t('editor_picker_search')}
              placeholderTextColor={colors.textFaint}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {shown.length === 0 ? (
            <Text style={styles.empty}>{t('editor_picker_empty')}</Text>
          ) : (
            <FlatList
              data={shown}
              keyExtractor={(it) => it.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isOpen = openIds.includes(item.id);
                return (
                  <TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => onPick(item.id)}>
                    <FileIconBadge fileName={item.name} />
                    <View style={styles.rowBody}>
                      <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                      {item.path !== item.name ? (
                        <Text style={styles.path} numberOfLines={1}>{item.path}</Text>
                      ) : null}
                    </View>
                    {isOpen ? <Text style={styles.openTag}>{t('editor_picker_open')}</Text> : null}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    height: '80%',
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
  title: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 15 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: spacing.md,
    paddingHorizontal: 12,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.ui, fontSize: 14, paddingVertical: 10 },
  empty: {
    color: colors.textMuted,
    fontFamily: fonts.ui,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowBody: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 14 },
  path: { color: colors.textMuted, fontFamily: fonts.ui, fontSize: 11 },
  openTag: { color: colors.accent, fontFamily: fonts.ui, fontSize: 11 },
});
