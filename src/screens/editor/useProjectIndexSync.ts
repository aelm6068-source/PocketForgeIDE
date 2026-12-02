// src/screens/editor/useProjectIndexSync.ts
// بيبني فهرس ملفات المشروع (للإكمال والاستيراد التلقائي) وبيبعته للمحرر،
// وبيحدّثه لما ملف يتعدّل.
import { useCallback, useEffect, useRef } from 'react';
import { loadFileContent } from '../../utils/projectStorage';
import { buildFilePath, type ProjectFile } from './useEditorFile';
import {
  buildIndex, extractExports, isIndexableFile, parsePackageDeps, MAX_INDEX_FILES,
  type IndexFile,
} from './projectIndex';

export function useProjectIndexSync(
  projectId: string,
  projectFiles: ProjectFile[],
  isReady: boolean,
  send: (index: unknown) => void
) {
  const entries = useRef(new Map<string, IndexFile>()); // fileId -> entry
  const packages = useRef<string[]>([]);
  const sendRef = useRef(send);
  sendRef.current = send;
  const filesRef = useRef(projectFiles);
  filesRef.current = projectFiles;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      sendRef.current(buildIndex(Array.from(entries.current.values()), packages.current));
    }, 600);
  }, []);

  // بناء أولي (وكل ما قايمة الملفات تتغير)
  useEffect(() => {
    if (!isReady) return;
    let cancelled = false;
    (async () => {
      const next = new Map<string, IndexFile>();
      const code = projectFiles.filter((f) => f.type === 'file' && isIndexableFile(f.name)).slice(0, MAX_INDEX_FILES);
      for (const f of code) {
        if (cancelled) return;
        try {
          const text = await loadFileContent(projectId, f.id);
          if (typeof text !== 'string') continue;
          const r = extractExports(text);
          next.set(f.id, { path: buildFilePath(f.id, projectFiles), exports: r.exports, def: r.def });
        } catch {
          // ملف مش مقروء: نتجاهله
        }
      }
      const pkg = projectFiles.find((f) => f.type === 'file' && f.name === 'package.json' && f.parentId === null);
      let names: string[] = [];
      if (pkg) {
        try {
          names = parsePackageDeps(await loadFileContent(projectId, pkg.id));
        } catch {
          names = [];
        }
      }
      if (cancelled) return;
      entries.current = next;
      packages.current = names;
      sendRef.current(buildIndex(Array.from(next.values()), names));
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, projectFiles, isReady]);

  // تعديل ملف: نحدّث مدخله فقط
  const onFileChanged = useCallback((fileId: string, text: string) => {
    const f = filesRef.current.find((x) => x.id === fileId);
    if (!f) return;
    if (f.name === 'package.json' && f.parentId === null) {
      packages.current = parsePackageDeps(text);
      push();
      return;
    }
    if (!isIndexableFile(f.name)) return;
    const r = extractExports(text);
    entries.current.set(fileId, { path: buildFilePath(fileId, filesRef.current), exports: r.exports, def: r.def });
    push();
  }, [push]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return onFileChanged;
}
