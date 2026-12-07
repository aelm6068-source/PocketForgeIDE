// src/components/ai/RemoteAccessCard.tsx
// كارت "الوصول عن بُعد" في إعداد الذكاء الاصطناعي: عنوان الوسيط، تشغيل/إيقاف، حالة الاتصال، ونسخ رابط MCP.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { colors, fonts, spacing, radius } from '../../theme/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { remoteService, remoteStore, useRemoteConfigInfo, useRemoteState } from '../../remote/remoteRuntime';
import { mcpUrl } from '../../remote/remoteStore';

interface Props {
  projectId: string;
  projectName: string;
}

export default function RemoteAccessCard({ projectId, projectName }: Props) {
  const { t } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const info = useRemoteConfigInfo();
  const st = useRemoteState();
  const [url, setUrl] = useState(info.workerUrl.replace(/^https:\/\//, ''));
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [link, setLink] = useState('');

  useEffect(() => {
    if (info.workerUrl) setUrl((cur) => (cur ? cur : info.workerUrl.replace(/^https:\/\//, '')));
  }, [info.workerUrl]);

  // الرابط الكامل (فيه المفتاح السري) مبيتعرضش كامل، بس بيتنسخ
  useEffect(() => {
    let alive = true;
    if (!info.hasKeys) {
      setLink('');
      return;
    }
    void remoteStore.config().then((c) => {
      if (alive) setLink(c ? mcpUrl(c) : '');
    });
    return () => {
      alive = false;
    };
  }, [info.hasKeys, info.workerUrl]);

  const save = async () => {
    const ok = await remoteStore.setWorkerUrl(url);
    setNote(ok ? { text: tr('remote_url_saved'), ok: true } : { text: tr('remote_url_bad'), ok: false });
  };

  const connect = async () => {
    setNote(null);
    if (url.trim() && url.trim().replace(/^https:\/\//, '') !== info.workerUrl.replace(/^https:\/\//, '')) {
      const ok = await remoteStore.setWorkerUrl(url);
      if (!ok) return setNote({ text: tr('remote_url_bad'), ok: false });
    }
    const r = await remoteService.connect(projectId);
    if (r === 'no_url') setNote({ text: tr('remote_need_url'), ok: false });
    else if (r === 'no_keys') setNote({ text: tr('remote_need_keys'), ok: false });
  };

  const copy = async () => {
    const c = await remoteStore.config();
    if (!c) return setNote({ text: tr('remote_need_url'), ok: false });
    await Clipboard.setStringAsync(mcpUrl(c));
    setNote({ text: tr('remote_copied'), ok: true });
  };

  const regen = () => {
    Alert.alert(tr('remote_regen'), tr('remote_regen_confirm'), [
      { text: tr('remote_cancel'), style: 'cancel' },
      {
        text: tr('remote_regen'),
        style: 'destructive',
        onPress: () => {
          const wasOn = remoteService.get().status !== 'off';
          remoteService.disconnect();
          void remoteStore.regenerate().then(() => (wasOn ? remoteService.connect(projectId) : undefined));
        },
      },
    ]);
  };

  const running = st.status !== 'off';
  const here = st.projectId === projectId;
  const statusText =
    st.status === 'error' && st.error
      ? tr('remote_st_' + st.error)
      : tr('remote_st_' + st.status);
  const masked = link ? link.replace(/\/mcp\/(.{4}).*$/, '/mcp/$1••••••••') : '';

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('remote_title')}</Text>
      <Text style={styles.intro}>{tr('remote_intro')}</Text>
      <Text style={styles.warn}>{tr('remote_warn')}</Text>

      <Text style={styles.label}>{tr('remote_url_label')}</Text>
      <TextInput
        style={styles.input}
        value={url}
        onChangeText={setUrl}
        placeholder={tr('remote_url_ph')}
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        keyboardType="url"
      />
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.chip, !url.trim() && styles.disabled]} onPress={() => void save()} disabled={!url.trim()} activeOpacity={0.7}>
          <Text style={styles.chipText}>{tr('remote_url_save')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.dot, st.status === 'on' ? styles.dotOn : st.status === 'error' ? styles.dotErr : st.status === 'connecting' ? styles.dotWait : null]} />
        <Text style={styles.status}>{statusText}</Text>
      </View>
      {running && st.projectId ? <Text style={styles.meta}>{tr('remote_project').split('{name}').join(here ? projectName : '…')}</Text> : null}

      <View style={styles.actions}>
        {!running || !here || st.status === 'error' ? (
          <TouchableOpacity style={styles.primary} onPress={() => void connect()} activeOpacity={0.8}>
            <Text style={styles.primaryText}>{running && !here ? tr('remote_connect_here') : tr('remote_connect')}</Text>
          </TouchableOpacity>
        ) : null}
        {running ? (
          <TouchableOpacity style={[styles.chip, styles.chipDanger]} onPress={() => remoteService.disconnect()} activeOpacity={0.7}>
            <Text style={styles.dangerText}>{tr('remote_disconnect')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {link ? (
        <View style={styles.linkBox}>
          <Text style={styles.label}>{tr('remote_mcp_label')}</Text>
          <Text style={styles.url} numberOfLines={1}>
            {masked}
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.chip} onPress={() => void copy()} activeOpacity={0.7}>
              <Text style={styles.chipText}>{tr('remote_copy')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.chip} onPress={regen} activeOpacity={0.7}>
              <Text style={styles.chipText}>{tr('remote_regen')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
      {note ? <Text style={note.ok ? styles.ok : styles.err}>{note.text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  title: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 14 },
  intro: { color: colors.textMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, marginTop: spacing.xs },
  warn: { color: colors.warning, fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, marginTop: spacing.xs, marginBottom: spacing.sm },
  label: { color: colors.text, fontFamily: fonts.uiMedium, fontSize: 12.5, marginTop: spacing.sm, marginBottom: spacing.xs },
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
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  chipDanger: { borderColor: colors.error },
  chipText: { color: colors.textMuted, fontFamily: fonts.uiMedium, fontSize: 12 },
  dangerText: { color: colors.error, fontFamily: fonts.uiMedium, fontSize: 12 },
  disabled: { opacity: 0.5 },
  primary: { backgroundColor: colors.accent, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignItems: 'center' },
  primaryText: { color: colors.text, fontFamily: fonts.uiSemibold, fontSize: 13 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.textFaint },
  dotOn: { backgroundColor: colors.success },
  dotWait: { backgroundColor: colors.warning },
  dotErr: { backgroundColor: colors.error },
  status: { color: colors.text, fontFamily: fonts.uiMedium, fontSize: 12.5, flexShrink: 1 },
  meta: { color: colors.textFaint, fontFamily: fonts.ui, fontSize: 11.5, marginTop: 2 },
  linkBox: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  url: { color: colors.textMuted, fontFamily: fonts.code, fontSize: 11 },
  ok: { color: colors.success, fontFamily: fonts.ui, fontSize: 12.5, marginTop: spacing.sm },
  err: { color: colors.error, fontFamily: fonts.ui, fontSize: 12.5, lineHeight: 19, marginTop: spacing.sm },
});
