// 發佈：把一筆做完的分析整理成公開網站用的資料包（shared/publish.ts），存到 examples/<id>.json，
// 並記在 examples/index.json（最新的在前面）。examples 資料夾在啟動網站的資料夾裡，EXAMPLES_DIR 可以換地方。
// 檔案都是先寫暫存檔再 rename（writeJson）：寫到一半失敗，舊檔不變；索引最後才寫，所以索引只列寫完整的資料包。
// examples/collections.json 是公開網站的分區（data/collections.json 只留發佈了的分析、沒有發佈分析的分區不列），發佈、取消發佈和改分區時都重寫。
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { buildBundle, type Bundle } from '../shared/publish.ts';
import type { Label } from '../shared/types.ts';
import { buildItems, savedBuild } from './analysis.ts';
import * as runs from './runs.ts';
import { readCollections, type Collection } from './collections.ts';

export const examplesDir = () => path.resolve(process.env.EXAMPLES_DIR || path.join(process.cwd(), 'examples'));

export interface IndexEntry {
  id: string;
  title: string;
  videoId: string | null;
  candidates: string[];
  duration: number;
  publishedAt: string;
  hash: string; // 發佈時資料包內容的雜湊：之後分析改了就和現在算出來的不一樣
}
export type PublishState = { state: 'none' } | { state: 'current' | 'changed'; publishedAt: string };

// 測試可以換掉寫檔的函式
export const deps = { write: runs.writeJson as (file: string, data: unknown) => Promise<void>, now: () => new Date().toISOString() };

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
    return []; // 還沒有發佈過
  }
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    throw new runs.RunError('examples/index.json 壞了', 500);
  }
}

// 這一筆現在的資料包（分析要做完才行）
export async function bundleOf(id: string): Promise<Bundle> {
  const got = await runs.getRun(id);
  const a = got.analysis;
  if (got.run.stages.analysis?.status !== 'done' || !a || a.complete === false || !got.transcript || !got.speakers) throw new runs.RunError('分析還沒做完，不能發佈', 409);
  const built = buildItems({ transcript: got.transcript, speakers: got.speakers, groups: a.groups, ...savedBuild(a) });
  return buildBundle({
    id,
    title: got.run.source.title || got.transcript.title || '分析',
    videoId: got.transcript.videoId ?? got.run.source.videoId,
    candidates: got.speakers.candidates || [],
    sentences: built.sents.filter((s) => s.speaker !== 'trimmed'),
    labels: a.labels as [string, Label][],
    overrides: a.overrides,
    edits: a.edits,
    summary: got.run.stages.summary?.status === 'done' ? got.summary : null,
    links: a.links ?? null,
    points: a.points ?? null,
    sections: got.speakers.sections ?? null,
  });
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

// 公開網站的分區：照本機的順序和名字，只留發佈了的分析，沒有發佈分析的分區不列。還沒發佈過、也沒有這個檔案就不寫
async function writePublicCollections(index: IndexEntry[]): Promise<void> {
  const dir = examplesDir();
  const file = path.join(dir, 'collections.json');
  if (!index.length && !existsSync(file)) return;
  const published = new Set(index.map((e) => e.id));
  const list: Collection[] = (await readCollections()).map((s) => ({ id: s.id, name: s.name, runs: s.runs.filter((r) => published.has(r)) })).filter((s) => s.runs.length);
  await mkdir(dir, { recursive: true });
  await deps.write(file, list);
}

// 分區改了：重寫公開網站的分區（和發佈排在同一個佇列，讀到的索引是最新的）
export const syncPublicCollections = (): Promise<void> => serial(async () => writePublicCollections(await readIndex()));

export function publish(id: string): Promise<IndexEntry> {
  return serial(async () => {
    const bundle = await bundleOf(id);
    const dir = examplesDir();
    await mkdir(dir, { recursive: true });
    const index = await readIndex();
    const old = index.find((e) => e.id === id);
    const entry: IndexEntry = { id, title: bundle.title, videoId: bundle.videoId, candidates: bundle.candidates.map((c) => c.name), duration: bundle.duration, publishedAt: old?.publishedAt ?? deps.now(), hash: hashOf(bundle) };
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
