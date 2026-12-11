import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { COLLECTION_NAME_MAX, UNSORTED_NAME, type Collection } from '#lib/rule/collections.ts';
import * as runs from './runs.ts';

export type { Collection };

const file = () => path.join(runs.dataDir(), 'collections.json');

export async function readCollections(): Promise<Collection[]> {
  let raw: string;
  try {
    raw = await readFile(file(), 'utf8');
  } catch {
    return [];
  }
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) throw new Error();
    return list;
  } catch {
    throw new runs.RunError('data/collections.json 壞了', 500);
  }
}

// 改分區排隊做（每次都是讀了再寫）
let queue: Promise<unknown> = Promise.resolve();
function change(fn: (list: Collection[]) => Collection[] | null): Promise<Collection[]> {
  const next = queue
    .catch(() => {})
    .then(async () => {
      const cur = await readCollections();
      const out = fn(cur);
      if (!out) return cur;
      await runs.writeJson(file(), out);
      return out;
    });
  queue = next;
  return next.then(async (list) => {
    const { syncPublicCollections } = await import('./publish-store.ts'); // publish-store.ts 也讀分區：用的時候才載入
    await syncPublicCollections();
    return list;
  });
}

const find = (list: Collection[], id: unknown): Collection => {
  const s = list.find((x) => x.id === id);
  if (!s) throw new runs.RunError('找不到這個分區', 404);
  return s;
};

export function checkName(name: unknown, list: Collection[], self?: string): string {
  if (typeof name !== 'string' || !name.trim()) throw new runs.RunError('分區的名字不能是空的');
  const n = name.trim();
  if ([...n].length > COLLECTION_NAME_MAX) throw new runs.RunError(`分區的名字最多 ${COLLECTION_NAME_MAX} 個字`);
  if (n === UNSORTED_NAME) throw new runs.RunError(`「${UNSORTED_NAME}」是保留的名字`);
  if (list.some((s) => s.id !== self && s.name === n)) throw new runs.RunError(`已經有「${n}」這個分區`);
  return n;
}

export function createCollection(name: unknown): Promise<Collection[]> {
  return change((list) => [...list, { id: `s${randomUUID().slice(0, 8)}`, name: checkName(name, list), runs: [] }]);
}

export function renameCollection(id: string, name: unknown): Promise<Collection[]> {
  return change((list) => {
    find(list, id);
    const n = checkName(name, list, id);
    return list.map((s) => (s.id === id ? { ...s, name: n } : s));
  });
}

export function deleteCollection(id: string): Promise<Collection[]> {
  return change((list) => {
    find(list, id);
    return list.filter((s) => s.id !== id);
  });
}

export function orderCollections(ids: unknown): Promise<Collection[]> {
  return change((list) => {
    if (
      !Array.isArray(ids) ||
      ids.length !== list.length ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => list.some((s) => s.id === id))
    )
      throw new runs.RunError('順序要剛好列出每一個分區一次');
    return ids.map((id) => find(list, id));
  });
}

export async function moveRun(runId: string, collection: unknown): Promise<Collection[]> {
  if (!(await runs.runExists(runId))) throw new runs.RunError('找不到這次分析', 404);
  return change((list) => {
    if (collection !== null) find(list, collection);
    const cur = list.find((s) => s.runs.includes(runId));
    if ((cur?.id ?? null) === collection) return null;
    return list.map((s) => ({
      ...s,
      runs: s.id === collection ? [...s.runs.filter((r) => r !== runId), runId] : s.runs.filter((r) => r !== runId),
    }));
  });
}

export function dropRun(runId: string): Promise<Collection[]> {
  return change((list) =>
    list.some((s) => s.runs.includes(runId))
      ? list.map((s) => ({ ...s, runs: s.runs.filter((r) => r !== runId) }))
      : null,
  );
}
