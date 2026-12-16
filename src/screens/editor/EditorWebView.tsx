// src/screens/editor/EditorWebView.tsx
import React, { useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { CompatibleWebView, type CompatibleWebViewInstance } from '../../utils/CompatibleWebView';
import { getEditorHtml } from './editorHtml';
import { colors } from '../../theme/colors';
import type { EditorLanguage } from './useEditorFile';

export type { EditorLanguage };

interface EditorWebViewProps {
  webviewRef: React.RefObject<CompatibleWebViewInstance | null>;
  getInit: () => { content: string; language: EditorLanguage; token: number; wrap: boolean; path: string; fontSize: number; fileId: string | null };
  onMessage: (event: any) => void;
  onProcessGone?: () => void;
}

export default function EditorWebView({ webviewRef, getInit, onMessage, onProcessGone }: EditorWebViewProps) {
  const handleLoadEnd = useCallback(() => {
    webviewRef.current?.postMessage(JSON.stringify({ type: 'init', payload: getInit() }));
  }, [webviewRef, getInit]);

  return (
    <View style={styles.container}>
      <CompatibleWebView
        ref={webviewRef}
        originWhitelist={['*']}
        source={{ html: getEditorHtml() }}
        onMessage={onMessage}
        onLoadEnd={handleLoadEnd}
        onRenderProcessGone={onProcessGone}
        onContentProcessDidTerminate={onProcessGone}
        javaScriptEnabled
        domStorageEnabled
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        scrollEnabled
        nestedScrollEnabled
        overScrollMode="always"
        bounces={false}
        style={styles.webview}
        containerStyle={styles.webviewContainer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  webview: { flex: 1, backgroundColor: colors.background },
  webviewContainer: { flex: 1, backgroundColor: colors.background },
});
