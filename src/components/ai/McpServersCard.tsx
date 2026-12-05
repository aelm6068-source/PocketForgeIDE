// src/components/ai/McpServersCard.tsx
// كارت سيرفرات MCP الخارجية في إعداد الذكاء الاصطناعي: إضافة (بعد اختبار الاتصال)، تفعيل/إيقاف، تحديث، وحذف.
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { mcpDeps, mcpStore, useMcpServers } from '../../ai/mcpRuntime';
import { addMcpServer, refreshMcpServer } from '../../ai/mcpActions';

const fill = (s: string, vars: Record<string, string | number>): string => Object.entries(vars).reduce((a, [k, v]) => a.split(`{${k}}`).join(String(v)), s);

export default function McpServersCard() {
  const { t } = useLanguage();
  const servers = useMcpServers();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const tr = (k: string) => t(k as TranslationKey);

  const errText = (e: string): string => {
    const known = ['format', 'https', 'private', 'duplicate', 'limit'];
    return known.includes(e) ? tr('mcp_err_' + e) : e;
  };

  const add = async () => {
    setBusy('add');
    setNote(null);
    const r = await addMcpServer(mcpStore, mcpDeps, { name, url, token });
    setBusy(null);
    if (r.ok) {
      setNote({ text: fill(tr('mcp_added'), { n: r.tools }), ok: true });
      setName('');
      setUrl('');
      setToken('');
    } else setNote({ text: errText(r.error), ok: false });
  };

  const refresh = async (id: string) => {
    setBusy(id);
    setNote(null);
    const r = await refreshMcpServer(mcpStore, mcpDeps, id);
    setBusy(null);
    setNote(r.ok ? { text: fill(tr('mcp_refreshed'), { n: r.tools }), ok: true } : { text: errText(r.error), ok: false });
  };

  const confirmRemove = (id: string, n: string) => {
    Alert.alert(tr('mcp_remove'), fill(tr('mcp_remove_confirm'), { name: n }), [
      { text: tr('mcp_cancel'), style: 'cancel' },
      { text: tr('mcp_remove'), style: 'destructive', onPress: () => void mcpStore.remove(id) },
    ]);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('mcp_title')}</Text>
      <Text style={styles.intro}>{tr('mcp_intro')}</Text>
      <Text style={styles.warn}>{tr('mcp_warn')}</Text>

      {servers.length === 0 ? <Text style={styles.none}>{tr('mcp_none')}</Text> : null}
      {servers.map((s) => (
        <View key={s.id} style={styles.server}>
          <View style={styles.rowBetween}>
            <Text style={styles.sName}>{s.name}</Text>
            <Text style={styles.meta}>{fill(tr('mcp_tools_n'), { n: s.tools.length })}</Text>
          </View>
          <Text style={styles.url} numberOfLines={1}>
            {s.url}
          </Text>
          {s.error ? <Text style={styles.err}>{s.error}</Text> : null}
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.chip, s.enabled && styles.chipOn]} onPress={() => mcpStore.setEnabled(s.id, !s.enabled)} activeOpacity={0.7}>
              <Text style={[styles.chipText, s.enabled && styles.chipTextOn]}>{s.enabled ? tr('mcp_on') : tr('mcp_off')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.chip} onPress={() => void refresh(s.id)} disabled={busy !== null} activeOpacity={0.7}>
              <Text style={styles.chipText}>{busy === s.id ? tr('mcp_adding') : tr('mcp_refresh')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.chip, styles.chipDanger]} onPress={() => confirmRemove(s.id, s.name)} activeOpacity={0.7}>
              <Text style={styles.dangerText}>{tr('mcp_remove')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder={tr('mcp_name')} placeholderTextColor={colors.textFaint} autoCorrect={false} />
      <TextInput
        style={styles.input}
        value={url}
        onChangeText={setUrl}
        placeholder={tr('mcp_url')}
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        keyboardType="url"
      />
      <TextInput
        style={styles.input}
        value={token}
        onChangeText={setToken}
        placeholder={tr('mcp_token')}
        placeholderTextColor={colors.textFaint}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <TouchableOpacity style={[styles.primary, (!url.trim() || busy !== null) && styles.disabled]} onPress={() => void add()} disabled={!url.trim() || busy !== null} activeOpacity={0.8}>
        <Text style={styles.primaryText}>{busy === 'add' ? tr('mcp_adding') : tr('mcp_add')}</Text>
      </TouchableOpacity>
      {note ? <Text style={note.ok ? styles.ok : styles.err}>{note.text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  title: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 14 },
  intro: { color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, marginTop: spacing.xs },
  warn: { color: colors.warning, fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, marginTop: spacing.xs, marginBottom: spacing.sm },
  none: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 12, marginBottom: spacing.sm },
  server: { paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sName: { color: colors.text, fontFamily: fonts.uiMedium, fontSize: 13 },
  meta: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11 },
  url: { color: colors.textMuted, fontFamily: fonts.code, fontSize: 11, marginTop: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  chipDanger: { borderColor: colors.error },
  chipText: { color: colors.textMuted, fontFamily: fonts.uiMedium, fontSize: 12 },
  chipTextOn: { color: colors.text },
  dangerText: { color: colors.error, fontFamily: fonts.uiMedium, fontSize: 12 },
  input: {
    color: colors.text,
    fontFamily: fonts.code,
    fontSize: 13,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  primary: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: spacing.sm + 2, alignItems: 'center', marginTop: spacing.md },
  primaryText: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 13.5 },
  disabled: { opacity: 0.5 },
  ok: { color: colors.success, fontFamily: fonts.ui, fontSize: 12.5, marginTop: spacing.sm },
  err: { color: colors.error, fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
});
