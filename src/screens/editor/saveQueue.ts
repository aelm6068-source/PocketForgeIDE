// src/screens/editor/saveQueue.ts
// طابور حفظ: أي تعديل بيتسجل فورًا في الذاكرة وبيتكتب على القرص بعد تأخير قصير،
// وflush() بيكتب كل المعلّق في نفس اللحظة (عند الخروج/تبديل الملف/الحفظ اليدوي).
export interface SaveQueueOptions {
  write: (fileId: string, content: string) => void;
  delay?: number;
  onChange?: (pendingIds: string[]) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

export function createSaveQueue(opts: SaveQueueOptions) {
  const delay = opts.delay ?? 400;
  const setT = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearT = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as any));
  const pending = new Map<string, string>();
  let timer: unknown = null;

  const notify = () => opts.onChange?.(Array.from(pending.keys()));

  const stopTimer = () => {
    if (timer !== null) {
      clearT(timer);
      timer = null;
    }
  };

  const flush = (fileId?: string) => {
    stopTimer();
    const ids = fileId ? (pending.has(fileId) ? [fileId] : []) : Array.from(pending.keys());
    for (const id of ids) {
      const content = pending.get(id)!;
      try {
        opts.write(id, content);
        pending.delete(id);
      } catch {
        // نسيبه معلّق عشان المحاولة الجاية
      }
    }
    if (pending.size > 0 && !fileId) schedule();
    notify();
  };

  const schedule = () => {
    stopTimer();
    timer = setT(() => {
      timer = null;
      flush();
    }, delay);
  };

  return {
    set(fileId: string, content: string) {
      pending.set(fileId, content);
      schedule();
      notify();
    },
    flush,
    has: (fileId: string) => pending.has(fileId),
    get: (fileId: string) => pending.get(fileId),
    size: () => pending.size,
    dispose() {
      flush();
      stopTimer();
    },
  };
}
