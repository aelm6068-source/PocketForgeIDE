// src/screens/editor/EditorScreen.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, AppState } from 'react-native';
import { colors } from '../../theme/colors';
import EditorToolbar from './EditorToolbar';
import EditorActionBar from './EditorActionBar';
import EditorSearchBar from './EditorSearchBar';
import EditorWebView from './EditorWebView';
import CodingKeyboard, { type KeyboardMode } from './CodingKeyboard';
import EditorInfoModal, { type InfoModalKind } from './EditorInfoModal';
import { useEditorState } from './useEditorState';
import { useEditorFile, getFileLanguage, type ProjectFile } from './useEditorFile';
import { createSaveQueue } from './saveQueue';
import { loadEditorPrefs, saveEditorPrefs } from './editorPrefs';

function getLanguageLabel(fileName: string): string {
  switch (getFileLanguage(fileName)) {
    case 'ts': case 'tsx': return 'TypeScript';
    case 'js': case 'jsx': return 'JavaScript';
    case 'json': return 'JSON';
    case 'jsonc': return 'JSON (comments)';
    case 'md': return 'Markdown';
    case 'css': return 'CSS';
    case 'html': return 'HTML';
    default: return 'Plain Text';
  }
}

const SAVE_DELAY = 400;

export default function EditorScreen({ route, navigation }: any) {
  const { projectId, projectName, files, initialFileId } = route.params as {
    projectId: string;
    projectName: string;
    files: ProjectFile[];
    initialFileId: string;
  };

  const editorFile = useEditorFile(projectId, files);
  const hasOpenedInitial = useRef(false);
  const [keyboardMode, setKeyboardMode] = useState<KeyboardMode>('custom');
  const [keyboardCollapsed, setKeyboardCollapsed] = useState(false);
  const [modalKind, setModalKind] = useState<InfoModalKind>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [wrap, setWrapState] = useState(false);
  const [unsavedIds, setUnsavedIds] = useState<string[]>([]);

  // أحدث نسخة من دوال الملفات (عشان الطابور بيتعمل مرة واحدة)
  const fileApiRef = useRef(editorFile);
  fileApiRef.current = editorFile;

  const queueRef = useRef<ReturnType<typeof createSaveQueue> | null>(null);
  if (!queueRef.current) {
    queueRef.current = createSaveQueue({
      delay: SAVE_DELAY,
      write: (id, content) => fileApiRef.current.persistFileContent(id, content),
      onChange: setUnsavedIds,
    });
  }
  const queue = queueRef.current;

  const onContentChange = useCallback((fileId: string, text: string) => {
    fileApiRef.current.setFileContentMemory(fileId, text);
    queue.set(fileId, text);
  }, [queue]);

  const editorState = useEditorState({ onContentChange });
  const stateRef = useRef(editorState);
  stateRef.current = editorState;

  useEffect(() => {
    if (!hasOpenedInitial.current && initialFileId) {
      editorFile.openFile(initialFileId);
      hasOpenedInitial.current = true;
    }
  }, [initialFileId, editorFile]);

  const activeFile = editorFile.activeFile;

  // تفضيل التفاف السطور: بيتحمّل مرة وبيفضل لحد ما المستخدم يطفيه
  const prefsLoaded = useRef(false);
  useEffect(() => {
    loadEditorPrefs().then((p) => {
      prefsLoaded.current = true;
      setWrapState(p.wrap);
      stateRef.current.setWrap(p.wrap);
    });
  }, []);

  const handleToggleWrap = useCallback(() => {
    const next = !wrap;
    setWrapState(next);
    stateRef.current.setWrap(next);
    saveEditorPrefs({ wrap: next });
  }, [wrap]);

  useEffect(() => {
    if (editorState.isReady) {
      editorState.setKeyboardLock(keyboardMode === 'custom');
      editorState.setWrap(wrap);
    }
  }, [keyboardMode, editorState.isReady]);

  // تبديل الملف: نحفظ اللي قبله فورًا، وبعدين نفتح الجديد
  const prevActiveIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeFile && prevActiveIdRef.current !== activeFile.id) {
      queue.flush();
      editorState.loadFile(activeFile.id, activeFile.content, getFileLanguage(activeFile.name));
      prevActiveIdRef.current = activeFile.id;
      setSearchVisible(false);
      editorState.clearSearch();
    }
  }, [activeFile, editorState, queue]);

  // حفظ فوري عند الخروج من الشاشة أو لما التطبيق يروح للخلفية
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') queue.flush();
    });
    const unsubNav = navigation.addListener?.('beforeRemove', () => queue.flush());
    return () => {
      sub.remove();
      if (typeof unsubNav === 'function') unsubNav();
      queue.dispose();
    };
  }, [navigation, queue]);

  const handleBack = () => {
    queue.flush();
    navigation.goBack();
  };

  const handleToggleSearch = () => {
    setSearchVisible((v) => {
      const next = !v;
      if (!next) editorState.clearSearch();
      return next;
    });
  };

  const openFilesView = useMemo(
    () => editorFile.openFiles.map((f) => ({ ...f, isDirty: unsavedIds.includes(f.id) })),
    [editorFile.openFiles, unsavedIds]
  );
  const dirtyFiles = openFilesView.filter((f) => f.isDirty).map((f) => ({ id: f.id, name: f.name }));

  if (!activeFile) {
    return <View style={styles.container} />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <EditorToolbar
        openFiles={openFilesView}
        activeFileId={editorFile.activeFileId}
        onSelectFile={editorFile.setActiveFile}
        onCloseFile={(fileId) => {
          queue.flush(fileId);
          editorFile.closeFile(fileId);
          if (editorFile.openFiles.length <= 1) {
            navigation.goBack();
          }
        }}
        onBack={handleBack}
        onUndo={editorState.undo}
        onRedo={editorState.redo}
        onToggleSearch={handleToggleSearch}
        isSearchActive={searchVisible}
        onToggleWrap={handleToggleWrap}
        isWrapped={wrap}
        hasUnsaved={unsavedIds.length > 0}
        onSave={() => queue.flush()}
      />

      <EditorSearchBar
        visible={searchVisible}
        searchResult={editorState.searchResult}
        onSearch={editorState.search}
        onNext={editorState.searchNext}
        onPrev={editorState.searchPrev}
        onGotoLine={editorState.gotoLine}
        onClose={handleToggleSearch}
      />

      <EditorActionBar
        fileName={activeFile.name}
        language={getLanguageLabel(activeFile.name)}
        status={editorState.diagnosticsStatus}
        errorCount={editorState.errors.length}
        warningCount={editorState.warnings.length}
        noticeCount={editorState.notices.length}
        dirtyFilesCount={dirtyFiles.length}
        onOpenModal={setModalKind}
      />

      <EditorWebView
        webviewRef={editorState.webviewRef}
        getInit={editorState.getInit}
        onMessage={editorState.handleWebViewMessage}
      />

      <CodingKeyboard
        mode={keyboardMode}
        collapsed={keyboardCollapsed}
        onToggleMode={() => setKeyboardMode((m) => (m === 'custom' ? 'native' : 'custom'))}
        onToggleCollapsed={() => setKeyboardCollapsed((c) => !c)}
        onInsertText={editorState.insertText}
        onCommand={editorState.sendKeyboardCommand}
      />

      <EditorInfoModal
        kind={modalKind}
        errors={editorState.errors}
        warnings={editorState.warnings}
        notices={editorState.notices}
        dirtyFiles={dirtyFiles}
        onClose={() => setModalKind(null)}
        onSelectDirtyFile={(fileId) => editorFile.setActiveFile(fileId)}
        onGotoLine={editorState.gotoLine}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
