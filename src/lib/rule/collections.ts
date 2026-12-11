// 分區（本機首頁和公開網站共用）：一區是一份分析編號的清單，照使用者排的順序。
// 不在任何一區的分析在本機叫「未歸類」（一定列在最後，空的也列），在公開網站叫「其他」（有發佈的分析才列）。
export interface Collection {
  id: string;
  name: string;
  runs: string[];
}

export const UNSORTED = 'unsorted';
export const UNSORTED_NAME = '未歸類';
export const OTHER = 'other';
export const OTHER_NAME = '其他';
export const COLLECTION_NAME_MAX = 20;
export const RUN_DRAG = 'application/x-debate-run'; // 本機首頁拖分析卡片時的資料型別

export interface Group<T> {
  id: string;
  name: string;
  items: T[];
}

// 依分區的順序分組（每一組裡照 items 原本的順序），最後一組是不在任何一區的。
// keepRest：剩下的那一組空的也列（本機的未歸類）；不然沒有東西就不列（公開網站的其他）
export function groupByCollection<T extends { id: string }>(
  collections: Collection[],
  items: T[],
  rest: { id: string; name: string; keepRest: boolean },
): Group<T>[] {
  const home = new Map<string, string>();
  for (const s of collections) for (const r of s.runs) if (!home.has(r)) home.set(r, s.id);
  const groups: Group<T>[] = collections.map((s) => ({
    id: s.id,
    name: s.name,
    items: items.filter((it) => home.get(it.id) === s.id),
  }));
  const left = items.filter((it) => !home.has(it.id));
  if (left.length || rest.keepRest) groups.push({ id: rest.id, name: rest.name, items: left });
  return groups;
}

// 這筆分析在哪一區（不在任何一區就是 null）
export const collectionOf = (collections: Collection[], runId: string): Collection | null =>
  collections.find((s) => s.runs.includes(runId)) ?? null;
