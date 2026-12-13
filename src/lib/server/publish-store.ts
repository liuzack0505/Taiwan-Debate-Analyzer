import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { runBundle, type Bundle } from '#lib/rule/publish.ts';
import { analysedRun } from '#lib/rule/saved-run.ts';
import * as runs from './runs.ts';
import { readCollections, type Collection } from './collection-store.ts';

export const examplesDir = () => path.resolve(process.env.EXAMPLES_DIR || path.join(process.cwd(), 'examples'));

export interface IndexEntry {
  id: string;
  title: string;
  videoId: string | null;
  candidates: string[];
  duration: number;
  publishedAt: string;
  hash: string;
}
export type PublishState = { state: 'none' } | { state: 'current' | 'changed'; publishedAt: string };

// 測試可以換掉寫檔的函式
export const deps = {
  write: runs.writeJson as (file: string, data: unknown) => Promise<void>,
  now: () => new Date().toISOString(),
};

const hashOf = (b: Bundle) => createHash('sha1').update(JSON.stringify(b)).digest('hex');

// 同一個資料夾的發佈、取消排隊做（索引是讀了再寫）
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.catch(() => {}).then(fn);
  queue = next;
  return next;
}

export async function readIndex(): Promise<IndexEntry[]> {
  let raw: string;
  try {
    raw = await readFile(path.join(examplesDir(), 'index.json'), 'utf8');
  } catch {
    return [];
  }
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    throw new runs.RunError('examples/index.json 壞了', 500);
  }
}

export async function bundleOf(id: string): Promise<Bundle> {
  const got = analysedRun(await runs.getRun(id));
  if (!got) throw new runs.RunError('分析還沒做完，不能發佈', 409);
  return runBundle(id, got);
}

export async function publishState(id: string): Promise<PublishState> {
  const entry = (await readIndex()).find((e) => e.id === id);
  if (!entry) {
    await runs.getRun(id); // 沒有這筆就 404
    return { state: 'none' };
  }
  try {
    return { state: hashOf(await bundleOf(id)) === entry.hash ? 'current' : 'changed', publishedAt: entry.publishedAt };
  } catch {
    return { state: 'changed', publishedAt: entry.publishedAt }; // 分析現在不完整（例如重跑中）：和發佈的不一樣
  }
}

async function writePublicCollections(index: IndexEntry[]): Promise<void> {
  const dir = examplesDir();
  const file = path.join(dir, 'collections.json');
  if (!index.length && !existsSync(file)) return;
  const published = new Set(index.map((e) => e.id));
  const list: Collection[] = (await readCollections())
    .map((s) => ({ id: s.id, name: s.name, runs: s.runs.filter((r) => published.has(r)) }))
    .filter((s) => s.runs.length);
  await mkdir(dir, { recursive: true });
  await deps.write(file, list);
}

// 和發佈排在同一個佇列，讀到的索引是最新的
export const syncPublicCollections = (): Promise<void> => serial(async () => writePublicCollections(await readIndex()));

export function publish(id: string): Promise<IndexEntry> {
  return serial(async () => {
    const bundle = await bundleOf(id);
    const dir = examplesDir();
    await mkdir(dir, { recursive: true });
    const index = await readIndex();
    const old = index.find((e) => e.id === id);
    const entry: IndexEntry = {
      id,
      title: bundle.title,
      videoId: bundle.videoId,
      candidates: bundle.candidates.map((c) => c.name),
      duration: bundle.duration,
      publishedAt: old?.publishedAt ?? deps.now(),
      hash: hashOf(bundle),
    };
    await deps.write(path.join(dir, `${id}.json`), bundle); // 先寫資料包，再寫索引
    const next = old ? index.map((e) => (e.id === id ? entry : e)) : [entry, ...index];
    await deps.write(path.join(dir, 'index.json'), next);
    await writePublicCollections(next);
    return entry;
  });
}

export function unpublish(id: string): Promise<void> {
  return serial(async () => {
    if (!runs.isRunId(id)) throw new runs.RunError('不合法的分析編號', 400);
    const dir = examplesDir();
    const index = await readIndex();
    if (index.some((e) => e.id === id)) {
      const next = index.filter((e) => e.id !== id);
      await deps.write(path.join(dir, 'index.json'), next); // 先從索引拿掉
      await writePublicCollections(next);
    }
    await rm(path.join(dir, `${id}.json`), { force: true });
  });
}
