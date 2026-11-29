// src/screens/editor/editorPickerCore.ts
// منطق قائمة "فتح ملف" داخل المحرر (بحث + الأحدث أولًا). بدون أي اعتماد على React.
export interface PickerItem {
  id: string;
  name: string;
  path: string;
}

const MAX_RESULTS = 100;

export function filterPicker(items: PickerItem[], query: string, recentIds: string[]): PickerItem[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    const rank = new Map(recentIds.map((id, i) => [id, i]));
    return items
      .slice()
      .sort((a, b) => {
        const ra = rank.has(a.id) ? (rank.get(a.id) as number) : Infinity;
        const rb = rank.has(b.id) ? (rank.get(b.id) as number) : Infinity;
        if (ra !== rb) return ra - rb;
        return a.path.localeCompare(b.path);
      })
      .slice(0, MAX_RESULTS);
  }
  const scored: { item: PickerItem; score: number }[] = [];
  for (const item of items) {
    const name = item.name.toLowerCase();
    const path = item.path.toLowerCase();
    let score = 0;
    if (name === q) score = 4;
    else if (name.startsWith(q)) score = 3;
    else if (name.includes(q)) score = 2;
    else if (path.includes(q)) score = 1;
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score || a.item.path.localeCompare(b.item.path));
  return scored.slice(0, MAX_RESULTS).map((s) => s.item);
}

// يحرّك قائمة "الأحدث" لما ملف يتفعّل
export function pushRecent(recent: string[], id: string, max = 30): string[] {
  return [id, ...recent.filter((r) => r !== id)].slice(0, max);
}
