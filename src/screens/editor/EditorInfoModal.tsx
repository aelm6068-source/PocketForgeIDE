// src/screens/editor/EditorInfoModal.tsx
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { FileIconBadge } from '../../theme/fileIcons';
import { useLanguage } from '../../i18n/LanguageContext';
import { TranslationKey } from '../../i18n/translations';
import { translate } from '../../i18n/translate';

export interface DiagnosticItem {
  id: string;
  line: number;
  col?: number;
  // كود القاعدة (مثلًا unusedImport) - بنترجمه محليًا. لو مفيش ترجمة بنعرض message كما هو
  code?: string;
  args?: Record<string, string | number>;
  message?: string;
}

// يبني رسالة + سبب للعنصر حسب لغة التطبيق
export function describeDiagnostic(item: DiagnosticItem): { message: string; reason: string | null } {
  if (item.code) {
    const key = ('lint_' + item.code) as TranslationKey;
    const text = translate(key, item.args);
    if (text !== key) {
      const whyKey = ('lint_' + item.code + '_why') as TranslationKey;
      const why = translate(whyKey, item.args);
      return { message: text, reason: why !== whyKey ? why : null };
    }
  }
  return { message: item.message ?? '', reason: null };
}

export interface DirtyFileItem {
  id: string;
  name: string;
}

export type InfoModalKind = 'errors' | 'warnings' | 'notices' | 'dirtyFiles' | null;

interface EditorInfoModalProps {
  kind: InfoModalKind;
  errors: DiagnosticItem[];
  warnings: DiagnosticItem[];
  notices: DiagnosticItem[];
  dirtyFiles: DirtyFileItem[];
  onClose: () => void;
  onSelectDirtyFile: (fileId: string) => void;
  onGotoLine: (line: number) => void;
}

function getModalConfig(kind: InfoModalKind, t: (key: TranslationKey) => string) {
  switch (kind) {
    case 'errors':
      return { title: t('editor_modal_errors_title'), icon: 'close-circle' as const, color: '#F25C5C' };
    case 'warnings':
      return { title: t('editor_modal_warnings_title'), icon: 'warning' as const, color: '#F2B84C' };
    case 'notices':
      return { title: t('editor_modal_notices_title'), icon: 'information-circle' as const, color: '#FFFFFF' };
    case 'dirtyFiles':
      return { title: t('editor_modal_dirty_title'), icon: 'ellipse' as const, color: colors.accent };
    default:
      return { title: '', icon: 'information-circle' as const, color: colors.textMuted };
  }
}

export default function EditorInfoModal({
  kind,
  errors,
  warnings,
  notices,
  dirtyFiles,
  onClose,
  onSelectDirtyFile,
  onGotoLine,
}: EditorInfoModalProps) {
  const { t } = useLanguage();

  if (!kind) return null;

  const config = getModalConfig(kind, t);
  const diagnostics = kind === 'errors' ? errors : kind === 'warnings' ? warnings : kind === 'notices' ? notices : [];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity style={styles.sheet} activeOpacity={1} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Ionicons name={config.icon} size={18} color={config.color} />
              <Text style={styles.title}>{config.title}</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {kind === 'dirtyFiles' ? (
            dirtyFiles.length === 0 ? (
              <Text style={styles.emptyText}>{t('editor_modal_dirty_empty')}</Text>
            ) : (
              <FlatList
                data={dirtyFiles}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.row}
                    onPress={() => {
                      onSelectDirtyFile(item.id);
                      onClose();
                    }}
                    activeOpacity={0.7}
                  >
                    <FileIconBadge fileName={item.name} />
                    <Text style={styles.rowText}>{item.name}</Text>
                    <View style={styles.dirtyDot} />
                  </TouchableOpacity>
                )}
              />
            )
          ) : diagnostics.length === 0 ? (
            <Text style={styles.emptyText}>
              {kind === 'errors'
                ? t('editor_modal_errors_empty')
                : kind === 'warnings'
                ? t('editor_modal_warnings_empty')
                : t('editor_modal_notices_empty')}
            </Text>
          ) : (
            <FlatList
              data={diagnostics}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const d = describeDiagnostic(item);
                return (
                  <TouchableOpacity
                    style={styles.row}
                    activeOpacity={0.7}
                    onPress={() => {
                      onGotoLine(item.line);
                      onClose();
                    }}
                  >
                    <Text style={[styles.lineTag, { color: config.color }]}>
                      {t('editor_modal_line_prefix')} {item.line}
                    </Text>
                    <View style={styles.rowBody}>
                      <Text style={styles.rowText}>{d.message}</Text>
                      {d.reason ? (
                        <Text style={styles.reasonText}>
                          {t('editor_modal_reason')}: {d.reason}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '55%',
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.uiSemibold,
    fontSize: 15,
  },
  emptyText: {
    color: colors.textMuted,
    fontFamily: fonts.ui,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowBody: {
    flex: 1,
    gap: 4,
  },
  reasonText: {
    color: colors.textMuted,
    fontFamily: fonts.ui,
    fontSize: 12,
    lineHeight: 18,
  },
  rowText: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.ui,
    fontSize: 13,
  },
  lineTag: {
    fontFamily: fonts.uiSemibold,
    fontSize: 12,
    minWidth: 52,
  },
  dirtyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
});