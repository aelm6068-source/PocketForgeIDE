// src/screens/editor/EditorScreen.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, AppState } from 'react-native';
import type { ViewInstance } from 'react-native';
import { colors } from '../../theme/colors';
import EditorToolbar from './EditorToolbar';
import EditorActionBar from './EditorActionBar';
import EditorSearchBar from './EditorSearchBar';
import EditorWebView from './EditorWebView';
import CodingKeyboard, { type KeyboardMode } from './CodingKeyboard';
import EditorInfoModal, { type InfoModalKind } from './EditorInfoModal';
import { useEditorState } from './useEditorState';
import { useEditorFile, getFileLanguage, buildFilePath, type ProjectFile } from './useEditorFile';
import { createSaveQueue } from './saveQueue';
import { loadEditorPrefs, updateEditorPrefs } from './editorPrefs';
import { clampFont, DEFAULT_FONT } from './editorPrefsCore';
import EditorActionsMenu from './EditorActionsMenu';
import { useProjectIndexSync } from './useProjectIndexSync';
import EditorErrorBoundary from './EditorErrorBoundary';
import NativeKeyToolbar from './NativeKeyToolbar';
import EditorFilePicker from './EditorFilePicker';
import { useKeyboardLift } from './useKeyboardLift';
import { pushRecent } from './editorPickerCore';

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

function EditorScreenInner({ route, navigation }: any) {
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [fontSize, setFontSizeState] = useState(DEFAULT_FONT);
  const barRef = useRef<ViewInstance>(null);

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

  const indexChangeRef = useRef<(fileId: string, text: string) => void>(() => {});
  const onContentChange = useCallback((fileId: string, text: string) => {
    fileApiRef.current.setFileContentMemory(fileId, text);
    queue.set(fileId, text);
    indexChangeRef.current(fileId, text);
  }, [queue]);

  const editorState = useEditorState({ onContentChange });
  const stateRef = useRef(editorState);
  stateRef.current = editorState;
  indexChangeRef.current = useProjectIndexSync(
    projectId, editorFile.projectFiles, editorState.isReady, editorState.setIndex
  );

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
      setKeyboardMode(p.keyboard);
      const fs = clampFont(p.fontSize);
      setFontSizeState(fs);
      stateRef.current.setFontSize(fs);
    });
  }, []);

  const handleToggleWrap = useCallback(() => {
    const next = !wrap;
    setWrapState(next);
    stateRef.current.setWrap(next);
    updateEditorPrefs({ wrap: next });
  }, [wrap]);

  const handleToggleKeyboard = useCallback(() => {
    const next: KeyboardMode = keyboardMode === 'custom' ? 'native' : 'custom';
    setKeyboardMode(next);
    updateEditorPrefs({ keyboard: next });
  }, [keyboardMode]);

  const handleFontSize = useCallback((n: number) => {
    const v = clampFont(n);
    setFontSizeState(v);
    stateRef.current.setFontSize(v);
    updateEditorPrefs({ fontSize: v });
  }, []);

  const lift = useKeyboardLift(keyboardMode === 'native', barRef);

  // الملفات الأحدث استخدامًا (لقائمة فتح ملف)
  useEffect(() => {
    if (editorFile.activeFileId) setRecentIds((r) => pushRecent(r, editorFile.activeFileId as string));
  }, [editorFile.activeFileId]);

  const handlePickFile = useCallback(
    async (fileId: string) => {
      setPickerOpen(false);
      await fileApiRef.current.openFile(fileId);
    },
    []
  );

  useEffect(() => {
    if (editorState.isReady) {
      editorState.setKeyboardLock(keyboardMode === 'custom');
      editorState.setWrap(wrap);
      editorState.setFontSize(fontSize);
    }
  }, [keyboardMode, editorState.isReady]);

  // تبديل الملف: نحفظ اللي قبله فورًا، وبعدين نفتح الجديد
  const prevActiveIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeFile && prevActiveIdRef.current !== activeFile.id) {
      queue.flush();
      editorState.loadFile(
        activeFile.id,
        activeFile.content,
        getFileLanguage(activeFile.name),
        buildFilePath(activeFile.id, editorFile.projectFiles)
      );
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
      style={[styles.container, { paddingBottom: lift }]}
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
        hasUnsaved={unsavedIds.length > 0}
        onSave={() => queue.flush()}
        onOpenPicker={() => setPickerOpen(true)}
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
        language={getLanguageLabel(activeFile.name)}
        status={editorState.diagnosticsStatus}
        errorCount={editorState.errors.length}
        warningCount={editorState.warnings.length}
        noticeCount={editorState.notices.length}
        dirtyFilesCount={dirtyFiles.length}
        onOpenModal={setModalKind}
        onOpenActions={() => setActionsOpen(true)}
      />

      <EditorWebView
        webviewRef={editorState.webviewRef}
        getInit={editorState.getInit}
        onMessage={editorState.handleWebViewMessage}
        onProcessGone={editorState.handleProcessGone}
      />

      {keyboardMode === 'custom' ? (
        <CodingKeyboard
          mode={keyboardMode}
          collapsed={keyboardCollapsed}
          onToggleMode={handleToggleKeyboard}
          onToggleCollapsed={() => setKeyboardCollapsed((c) => !c)}
          onInsertText={editorState.insertText}
          onCommand={editorState.sendKeyboardCommand}
        />
      ) : (
        <NativeKeyToolbar
          barRef={barRef}
          onInsertText={editorState.insertText}
          onInsertPair={editorState.insertPair}
          onCommand={editorState.sendKeyboardCommand}
          onSwitchToCustom={handleToggleKeyboard}
        />
      )}

      <EditorFilePicker
        visible={pickerOpen}
        projectFiles={editorFile.projectFiles}
        openIds={editorFile.openFiles.map((f) => f.id)}
        recentIds={recentIds}
        onPick={handlePickFile}
        onClose={() => setPickerOpen(false)}
      />

      <EditorActionsMenu
        visible={actionsOpen}
        fontSize={fontSize}
        onRun={editorState.runCommand}
        onFontSize={handleFontSize}
        wrapped={wrap}
        searchActive={searchVisible}
        onToggleWrap={handleToggleWrap}
        onToggleSearch={handleToggleSearch}
        onClose={() => setActionsOpen(false)}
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

export default function EditorScreen(props: any) {
  return (
    <EditorErrorBoundary onBack={() => props.navigation?.goBack?.()}>
      <EditorScreenInner {...props} />
    </EditorErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
