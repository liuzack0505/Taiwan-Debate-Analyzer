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
export const RUN_DRAG = 'application/x-debate-run';

export interface Group<T> {
  id: string;
  name: string;
  items: T[];
}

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

export const collectionOf = (collections: Collection[], runId: string): Collection | null =>
  collections.find((s) => s.runs.includes(runId)) ?? null;
