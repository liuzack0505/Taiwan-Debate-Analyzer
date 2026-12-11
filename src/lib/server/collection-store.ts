// 分區：使用者把分析分成幾區（例如 2026地方選舉、2026公投），首頁一次只看一區。
// 分區只是一份清單 data/collections.json（照使用者排的順序，每一區記它有哪些分析的編號）；分析的資料夾都在 data/runs/，不會搬動，
// 所以分析進行中也能改名、刪除、移動。一筆分析最多在一區；不在任何一區的就是「未歸類」（不記在檔案裡，不能改名、不能刪）。
// 每次改了都重寫公開網站用的 examples/collections.json（publish-store.ts），不用重新發佈。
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
    return []; // 還沒有分區
  }
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) throw new Error();
    return list;
  } catch {
    throw new runs.RunError('data/collections.json 壞了', 500);
  }
}

// 改分區排隊做（每次都是讀了再寫）；寫完再更新公開網站的分區
let queue: Promise<unknown> = Promise.resolve();
function change(fn: (list: Collection[]) => Collection[] | null): Promise<Collection[]> {
  const next = queue
    .catch(() => {})
    .then(async () => {
      const cur = await readCollections();
      const out = fn(cur);
      if (!out) return cur; // 沒有改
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

// 名字：去掉前後空白後不能是空的、最多 20 個字、不能和別的分區同名、不能叫「未歸類」
export function checkName(name: unknown, list: Collection[], self?: string): string {
  if (typeof name !== 'string' || !name.trim()) throw new runs.RunError('分區的名字不能是空的');
  const n = name.trim();
  if ([...n].length > COLLECTION_NAME_MAX) throw new runs.RunError(`分區的名字最多 ${COLLECTION_NAME_MAX} 個字`);
  if (n === UNSORTED_NAME) throw new runs.RunError(`「${UNSORTED_NAME}」是保留的名字`);
  if (list.some((s) => s.id !== self && s.name === n)) throw new runs.RunError(`已經有「${n}」這個分區`);
  return n;
}

// 新的分區放在最後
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

// 刪掉分區：它的分析回到未歸類（分析本身不刪）
export function deleteCollection(id: string): Promise<Collection[]> {
  return change((list) => {
    find(list, id);
    return list.filter((s) => s.id !== id);
  });
}

// 新的順序：每一個分區剛好一次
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

// 把一筆分析移到某一區；collection 是 null 就是移到未歸類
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

// 刪除分析時從分區拿掉
export function dropRun(runId: string): Promise<Collection[]> {
  return change((list) =>
    list.some((s) => s.runs.includes(runId))
      ? list.map((s) => ({ ...s, runs: s.runs.filter((r) => r !== runId) }))
      : null,
  );
}
