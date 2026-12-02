// src/screens/editor/useEditorState.ts
import { useState, useRef, useCallback } from 'react';
import type WebView from 'react-native-webview';
import type { DiagnosticItem } from './EditorInfoModal';
import type { EditorLanguage } from './useEditorFile';

interface UseEditorStateParams {
  // بيتنادى مع كل تعديل حقيقي من المستخدم (مش عند فتح ملف)
  onContentChange?: (fileId: string, text: string) => void;
}

export interface SearchResult {
  total: number;
  index: number;
}

export type DiagnosticsStatus = 'checking' | 'clean' | 'notice' | 'warning' | 'error';

export function useEditorState({ onContentChange }: UseEditorStateParams = {}) {
  const [isReady, setIsReady] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult>({ total: 0, index: 0 });
  const [errors, setErrors] = useState<DiagnosticItem[]>([]);
  const [warnings, setWarnings] = useState<DiagnosticItem[]>([]);
  const [notices, setNotices] = useState<DiagnosticItem[]>([]);
  const [diagnosticsStatus, setDiagnosticsStatus] = useState<DiagnosticsStatus>('checking');
  const webviewRef = useRef<WebView>(null);

  // الملف المعروض حاليًا في المحرر + رقم "الجلسة": أي رسالة جاية من الـ WebView
  // برقم قديم (من ملف سابق) بتتجاهل، فمستحيل تتنسب لملف غلط
  const tokenRef = useRef(0);
  const docRef = useRef<{ fileId: string | null; text: string; language: EditorLanguage }>({
    fileId: null,
    text: '',
    language: 'text',
  });
  const onChangeRef = useRef(onContentChange);
  onChangeRef.current = onContentChange;
  const wrapRef = useRef(false);
  const pathRef = useRef('');
  const fontRef = useRef(14);

  const postToEditor = useCallback((type: string, payload: any) => {
    webviewRef.current?.postMessage(JSON.stringify({ type, payload }));
  }, []);

  const handleWebViewMessage = useCallback((event: any) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'contentChanged') {
        const { text, token } = msg.payload || {};
        if (token !== tokenRef.current || typeof text !== 'string') return;
        docRef.current.text = text;
        const id = docRef.current.fileId;
        if (id) onChangeRef.current?.(id, text);
      } else if (msg.type === 'ready') {
        setIsReady(true);
      } else if (msg.type === 'searchResult') {
        setSearchResult(msg.payload);
      } else if (msg.type === 'diagnosticsChecking') {
        setDiagnosticsStatus('checking');
      } else if (msg.type === 'diagnostics') {
        if (msg.payload?.token !== tokenRef.current) return;
        const e: DiagnosticItem[] = msg.payload.errors || [];
        const w: DiagnosticItem[] = msg.payload.warnings || [];
        const n: DiagnosticItem[] = msg.payload.notices || [];
        setErrors(e);
        setWarnings(w);
        setNotices(n);
        setDiagnosticsStatus(e.length ? 'error' : w.length ? 'warning' : n.length ? 'notice' : 'clean');
      } else if (msg.type === 'error') {
        console.warn('[Editor WebView Error]', msg.payload);
      }
    } catch (e) {
      console.warn('[Editor] فشل تحليل رسالة الـ WebView', e);
    }
  }, []);

  // فتح ملف داخل المحرر (مش تعديل من المستخدم، فمفيش استدعاء لـ onContentChange)
  const loadFile = useCallback((fileId: string, text: string, language: EditorLanguage, path: string = '') => {
    tokenRef.current += 1;
    docRef.current = { fileId, text, language };
    pathRef.current = path;
    setErrors([]);
    setWarnings([]);
    setNotices([]);
    setDiagnosticsStatus('checking');
    postToEditor('setFile', { text, language, token: tokenRef.current, path, fileId });
  }, [postToEditor]);

  // الحمولة اللي بتتبعت لأول مرة لما الصفحة تخلص تحميل
  const getInit = useCallback(() => ({
    content: docRef.current.text,
    language: docRef.current.language,
    token: tokenRef.current,
    wrap: wrapRef.current,
    path: pathRef.current,
    fontSize: fontRef.current,
    fileId: docRef.current.fileId,
  }), []);

  // النظام قتل الـ WebView (ذاكرة/خلفية): نعيد تحميله، وبيرجع بآخر نص عندنا
  const handleProcessGone = useCallback(() => {
    setIsReady(false);
    webviewRef.current?.reload();
  }, []);

  const setFontSize = useCallback((n: number) => {
    fontRef.current = n;
    postToEditor('setFontSize', n);
  }, [postToEditor]);
  const setIndex = useCallback((index: unknown) => postToEditor('setIndex', index), [postToEditor]);
  const runCommand = useCallback((name: string) => postToEditor('runCommand', name), [postToEditor]);

  const setWrap = useCallback((on: boolean) => {
    wrapRef.current = on;
    postToEditor('setWrap', on);
  }, [postToEditor]);

  const undo = useCallback(() => postToEditor('command', 'undo'), [postToEditor]);
  const redo = useCallback(() => postToEditor('command', 'redo'), [postToEditor]);
  const selectAll = useCallback(() => postToEditor('command', 'selectAll'), [postToEditor]);

  const insertText = useCallback((text: string) => postToEditor('insertText', text), [postToEditor]);
  const insertPair = useCallback((open: string, close: string) => postToEditor('insertPair', { open, close }), [postToEditor]);
  const sendKeyboardCommand = useCallback((c: string) => postToEditor('keyboardCommand', c), [postToEditor]);
  const setKeyboardLock = useCallback((useCustom: boolean) => postToEditor('setKeyboardLock', useCustom), [postToEditor]);

  const search = useCallback((query: string, caseSensitive: boolean = false) => {
    postToEditor('search', { query, caseSensitive });
  }, [postToEditor]);
  const searchNext = useCallback(() => postToEditor('searchNext', null), [postToEditor]);
  const searchPrev = useCallback(() => postToEditor('searchPrev', null), [postToEditor]);
  const clearSearch = useCallback(() => {
    postToEditor('clearSearch', null);
    setSearchResult({ total: 0, index: 0 });
  }, [postToEditor]);
  const gotoLine = useCallback((n: number) => postToEditor('gotoLine', n), [postToEditor]);

  return {
    webviewRef,
    isReady,
    searchResult,
    errors,
    warnings,
    notices,
    diagnosticsStatus,
    handleWebViewMessage,
    handleProcessGone,
    loadFile,
    getInit,
    setWrap,
    setFontSize,
    setIndex,
    runCommand,
    undo,
    redo,
    selectAll,
    insertText,
    insertPair,
    sendKeyboardCommand,
    setKeyboardLock,
    search,
    searchNext,
    searchPrev,
    clearSearch,
    gotoLine,
  };
}
