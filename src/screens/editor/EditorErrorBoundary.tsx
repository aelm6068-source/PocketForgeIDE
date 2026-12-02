// src/screens/editor/EditorErrorBoundary.tsx
// لو حصل خطأ غير متوقع في شاشة المحرر: بدل ما التطبيق يقفل، تظهر رسالة وزرار لإعادة التحميل.
// الحفظ مضمون: الطابور بيكتب كل التعديلات المعلّقة لما الشاشة تتفكك.
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';

function Fallback({ onReload, onBack }: { onReload: () => void; onBack: () => void }) {
  const { t } = useLanguage();
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t('editor_crash_title' as any)}</Text>
      <Text style={styles.body}>{t('editor_crash_body' as any)}</Text>
      <TouchableOpacity style={styles.primary} onPress={onReload}>
        <Text style={styles.primaryText}>{t('editor_crash_reload' as any)}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondary} onPress={onBack}>
        <Text style={styles.secondaryText}>{t('editor_crash_back' as any)}</Text>
      </TouchableOpacity>
    </View>
  );
}

interface Props {
  children: React.ReactNode;
  onBack: () => void;
}

export default class EditorErrorBoundary extends React.Component<Props, { failed: boolean; attempt: number }> {
  state = { failed: false, attempt: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[Editor] crashed', error);
  }

  render() {
    if (this.state.failed) {
      return (
        <Fallback
          onReload={() => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))}
          onBack={this.props.onBack}
        />
      );
    }
    return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: 12 },
  title: { color: colors.text, fontSize: 17, fontFamily: fonts.uiSemibold, textAlign: 'center' },
  body: { color: colors.textMuted, fontSize: 13, fontFamily: fonts.ui, textAlign: 'center', lineHeight: 20 },
  primary: { backgroundColor: colors.accent, paddingHorizontal: 22, paddingVertical: 11, borderRadius: radius.md },
  primaryText: { color: '#fff', fontSize: 14, fontFamily: fonts.uiSemibold },
  secondary: { paddingHorizontal: 22, paddingVertical: 10 },
  secondaryText: { color: colors.textMuted, fontSize: 13, fontFamily: fonts.ui },
});
