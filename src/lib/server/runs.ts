import { laterStages, STAGE_LABEL, STAGES } from '#lib/definition/stages.ts';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SavedRun, StageFiles } from '#lib/rule/saved-run.ts';
import type {
  Progress,
  Run,
  RunSource,
  SourceKind,
  StageName,
  StageState,
  StageStatus,
} from '#lib/definition/type/run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import { state } from './state.ts';

// 建置後的程式碼在 build/ 裡，不能用程式檔的位置算
export const dataDir = () => path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
export const runsDir = () => path.join(dataDir(), 'runs');

export { STAGES, STAGE_LABEL };
export const STATUSES: StageStatus[] = ['pending', 'running', 'done', 'failed'];
export const SOURCE_KINDS: SourceKind[] = ['youtube', 'paste', 'sample'];
const FILES: Record<StageName, string> = {
  transcript: 'transcript.json',
  speakers: 'speakers.json',
  units: 'units.json',
  analysis: 'analysis.json',
  summary: 'summary.json',
};
const VERSION = 1;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const INTERRUPTED = '伺服器重新啟動，這一步被中斷';

export class RunError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export class RunDeleted extends RunError {
  constructor() {
    super('這次分析已經刪除', 404);
  }
}

export function logJobError(e: unknown): void {
  if (!(e instanceof RunDeleted)) console.error(e);
}

export const isRunId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);

function runPath(id: unknown, ...rest: string[]): string {
  if (!isRunId(id)) throw new RunError('不合法的分析編號', 400);
  const base = runsDir();
  const p = path.resolve(base, id, ...rest);
  if (p !== path.join(base, id) && !p.startsWith(path.join(base, id) + path.sep))
    throw new RunError('不合法的路徑', 400);
  return p;
}

const locks = state.locks;
function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(id) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(() => {
      if (state.deleted.has(id)) throw new RunDeleted();
      return fn();
    });
  locks.set(id, next);
  next.finally(() => locks.get(id) === next && locks.delete(id)).catch(() => {});
  return next;
}

// Windows 不允許 rename 蓋掉正被別人開著讀的檔案（EPERM/EBUSY/EACCES）：瀏覽器輪詢 GET /api/runs/:id 時，
// 分析存檔就會撞上。讀取通常只持續幾毫秒，所以短暫退讓後重試；超過就丟出最後的錯誤，並刪掉暫存檔。
export const RENAME_RETRIES = 65; // 等待 5, 10, … 50 ms 之後固定 50 ms，合計約 3 秒
export const RENAME_RETRY_CODES = ['EPERM', 'EBUSY', 'EACCES'];
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface WriteOpts {
  rename?: (from: string, to: string) => Promise<unknown>;
  wait?: (ms: number) => Promise<unknown>;
}

export const writeJson = (file: string, data: unknown, opts?: WriteOpts) =>
  writeAtomic(file, JSON.stringify(data, null, 1), opts);

async function writeAtomic(
  file: string,
  content: string,
  { rename: rn = rename, wait = sleep }: WriteOpts = {},
): Promise<void> {
  const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  await writeFile(tmp, content);
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        await rn(tmp, file);
        return;
      } catch (e) {
        if (attempt >= RENAME_RETRIES || !RENAME_RETRY_CODES.includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
        await wait(Math.min(5 * (attempt + 1), 50));
      }
    }
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

async function readRun(id: unknown): Promise<Run> {
  let raw: string;
  try {
    raw = await readFile(runPath(id, 'run.json'), 'utf8');
  } catch (e) {
    if (e instanceof RunError) throw e;
    throw new RunError('找不到這次分析', 404);
  }
  let run: Run;
  try {
    run = JSON.parse(raw);
  } catch {
    throw new RunError('這次分析的紀錄檔壞了', 500);
  }
  if (run?.version !== VERSION || run.id !== id || !run.stages) throw new RunError('這次分析的紀錄格式不認得', 500);
  return run;
}

const now = () => new Date().toISOString();
const fresh = (): StageState => ({ status: 'pending' });

export interface NewRun {
  source?: Partial<RunSource> | null;
  candidates?: Candidate[];
  moderator?: string | null;
}

export async function createRun({ source, candidates = [], moderator = null }: NewRun = {}): Promise<Run> {
  if (!source || !SOURCE_KINDS.includes(source.kind as SourceKind))
    throw new RunError(`source.kind 必須是 ${SOURCE_KINDS.join('、')}`);
  const id = randomUUID();
  const t = now();
  const run: Run = {
    version: VERSION,
    id,
    createdAt: t,
    updatedAt: t,
    source: {
      kind: source.kind as SourceKind,
      ...(source.url ? { url: String(source.url).slice(0, 500) } : {}),
      ...(source.videoId ? { videoId: String(source.videoId).slice(0, 20) } : {}),
      ...(source.title ? { title: String(source.title).slice(0, 300) } : {}),
    },
    candidates: Array.isArray(candidates) ? candidates : [],
    ...(moderator ? { moderator: String(moderator).slice(0, 40) } : {}),
    stages: Object.fromEntries(STAGES.map((s) => [s, fresh()])) as Run['stages'],
  };
  await mkdir(runPath(id), { recursive: true });
  await writeJson(runPath(id, 'run.json'), run);
  return run;
}

export function setReference(id: string, text: unknown): Promise<void> {
  return withLock(id, async () => {
    await readRun(id);
    await writeAtomic(runPath(id, 'reference.txt'), String(text));
  });
}
export function clearReference(id: string): Promise<void> {
  return withLock(id, async () => {
    await readRun(id);
    await rm(runPath(id, 'reference.txt'), { force: true });
  });
}
export async function getReference(id: string): Promise<string | null> {
  try {
    return await readFile(runPath(id, 'reference.txt'), 'utf8');
  } catch (e) {
    if (e instanceof RunError) throw e;
    return null;
  }
}

// 進行中步驟的進度只放在記憶體（id → { stage, progress }），不寫進 run.json：
// 網頁每秒輪詢進度，如果每次都要讀檔、每個批次都要改寫 run.json，Windows 上讀檔會擋住存檔的 rename。
const live = state.live;

export function liveProgress(
  id: string,
): { running: true; stage: StageName; progress: Progress | null | undefined } | { running: false } {
  const e = live.get(id);
  return e ? { running: true, stage: e.stage, progress: e.progress } : { running: false };
}

function withLive(id: string, run: Run): Run {
  const e = live.get(id);
  if (!e || run.stages?.[e.stage]?.status !== 'running') return run;
  return { ...run, stages: { ...run.stages, [e.stage]: { ...run.stages[e.stage], progress: e.progress } } };
}

export type { SavedRun, StageFiles };

export async function runExists(id: unknown): Promise<boolean> {
  try {
    await stat(runPath(id));
    return true;
  } catch (e) {
    if (e instanceof RunError) throw e;
    return false;
  }
}

export async function getRun(id: string): Promise<SavedRun> {
  const run = withLive(id, await readRun(id));
  const [transcript, speakers, units, analysis, summary] = await Promise.all([
    readStageFile(id, 'transcript'),
    readStageFile(id, 'speakers'),
    readStageFile(id, 'units'),
    readStageFile(id, 'analysis'),
    readStageFile(id, 'summary'),
  ]);
  return { run, transcript, speakers, units, analysis, summary, reference: await getReference(run.id) };
}

export interface RunSummary {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  source?: RunSource;
  candidates?: string[];
  stages?: Run['stages'];
  published?: boolean;
  unreadable?: boolean;
  error?: string;
}

const summary = (run: Run): RunSummary => ({
  id: run.id,
  createdAt: run.createdAt,
  updatedAt: run.updatedAt,
  source: run.source,
  candidates: (run.candidates || []).map((c) => c.name).filter(Boolean),
  stages: run.stages,
});

export async function listRuns(): Promise<RunSummary[]> {
  let names: string[] = [];
  try {
    names = await readdir(runsDir());
  } catch {
    return [];
  }
  const out: RunSummary[] = [];
  for (const id of names.filter(isRunId)) {
    try {
      out.push(summary(withLive(id, await readRun(id))));
    } catch (e) {
      out.push({ id, unreadable: true, error: (e as Error).message });
    }
  }
  const { readIndex } = await import('./publish-store.ts');
  const published = new Set((await readIndex().catch(() => [])).map((e) => e.id));
  for (const r of out) r.published = published.has(r.id);
  return out.sort(
    (a, b) => (a.unreadable ? 1 : 0) - (b.unreadable ? 1 : 0) || String(b.createdAt).localeCompare(String(a.createdAt)),
  );
}

function checkStage(stage: string): asserts stage is StageName {
  if (!(STAGES as readonly string[]).includes(stage))
    throw new RunError(`未知的步驟「${stage}」，只能是 ${STAGES.join('、')}`);
}

export interface StagePatch {
  status: StageStatus;
  error?: string;
}

async function applyStage(
  id: string,
  run: Run,
  stage: StageName,
  patch: StagePatch,
  { keepLater = false }: { keepLater?: boolean } = {},
): Promise<Run> {
  checkStage(stage);
  const status = patch?.status;
  if (!STATUSES.includes(status)) throw new RunError(`status 必須是 ${STATUSES.join('、')}`);
  const t = now();
  const cur = run.stages[stage] || fresh();
  const next: StageState = { status };
  if (status === 'running') next.startedAt = t;
  else if (status === 'done' || status === 'failed') {
    if (cur.startedAt) next.startedAt = cur.startedAt;
    next.finishedAt = t;
  }
  if (status === 'failed') next.error = String(patch.error || '失敗').slice(0, 500);
  run.stages[stage] = next;
  if (status === 'done' && !keepLater) {
    for (const later of laterStages(stage)) {
      run.stages[later] = fresh();
      // 講者改了：切好的單位留著，沒有改到的輪次還用得上（refreshUnitsStage 再決定這一步算不算做完）
      if (!(stage === 'speakers' && later === 'units')) await rm(runPath(id, FILES[later]), { force: true });
    }
  }
  run.updatedAt = t;
  await writeJson(runPath(id, 'run.json'), run);
  // 檔案都寫好之後才改記憶體：輪詢看到「不在跑了」時，結果檔一定已經存在
  if (status === 'running') live.set(id, { stage, progress: undefined });
  else if (live.get(id)?.stage === stage) live.delete(id);
  return run;
}

// 一筆分析同時只有一個步驟在跑。跑的時候，別的地方不能開始、做完、重設或刪掉任何一個步驟（否則兩份工作會互相覆蓋）
export const runningStage = (run: Run): StageName | undefined =>
  STAGES.find((s) => run.stages[s]?.status === 'running');
export function refuseWhileRunning(run: Run): void {
  const busy = runningStage(run);
  if (busy) throw new RunError(`「${STAGE_LABEL[busy]}」進行中，請先取消`, 409);
}

export interface Owner {
  owner?: StageName;
}
function allowed(run: Run, owner: StageName | undefined): boolean {
  if (owner) return run.stages[owner]?.status === 'running';
  refuseWhileRunning(run);
  return true;
}

export function setStage(id: string, stage: StageName, patch: StagePatch): Promise<Run>;
export function setStage(id: string, stage: StageName, patch: StagePatch, opts: Owner): Promise<Run | null>;
export function setStage(id: string, stage: StageName, patch: StagePatch, { owner }: Owner = {}): Promise<Run | null> {
  return withLock(id, async () => {
    const run = await readRun(id);
    if (!allowed(run, owner)) return null;
    return applyStage(id, run, stage, patch);
  });
}

async function readStageFile<S extends StageName>(id: string, stage: S): Promise<StageFiles[S] | null> {
  try {
    return JSON.parse(await readFile(runPath(id, FILES[stage]), 'utf8'));
  } catch {
    return null;
  }
}

export async function setProgress(id: string, stage: StageName, progress: Progress | null | undefined): Promise<void> {
  const e = live.get(id);
  if (e && e.stage === stage) e.progress = progress;
}

// 分析中途存部分結果、使用者改類別都走這裡，所以兩邊不會互相蓋掉
export function updateStageFile<S extends StageName>(
  id: string,
  stage: S,
  fn: (cur: StageFiles[S] | null) => StageFiles[S] | undefined | Promise<StageFiles[S] | undefined>,
  { owner }: Owner = {},
): Promise<StageFiles[S] | null> {
  checkStage(stage);
  return withLock(id, async () => {
    const run = await readRun(id);
    if (owner && run.stages[owner]?.status !== 'running') return null;
    const next = await fn(await readStageFile(id, stage));
    if (next === undefined) return null;
    await writeJson(runPath(id, FILES[stage]), next);
    return next;
  });
}

export function discardStageFile(id: string, stage: StageName, { owner }: Owner = {}): Promise<void> {
  checkStage(stage);
  return withLock(id, async () => {
    const run = await readRun(id);
    if (!allowed(run, owner)) return;
    await rm(runPath(id, FILES[stage]), { force: true });
  });
}

export interface StageExtra {
  candidates?: Candidate[];
  moderator?: string;
  source?: Partial<RunSource>;
  keepLater?: boolean;
  owner?: StageName;
}

export type StageData<S extends StageName> =
  | StageFiles[S]
  | ((cur: StageFiles[S] | null) => StageFiles[S] | Promise<StageFiles[S]>);
export function completeStage<S extends StageName>(
  id: string,
  stage: S,
  data: StageData<S>,
  extra?: Omit<StageExtra, 'owner'>,
): Promise<Run>;
export function completeStage<S extends StageName>(
  id: string,
  stage: S,
  data: StageData<S>,
  extra: StageExtra,
): Promise<Run | null>;
export function completeStage<S extends StageName>(
  id: string,
  stage: S,
  data: StageData<S>,
  extra: StageExtra = {},
): Promise<Run | null> {
  checkStage(stage);
  return withLock(id, async () => {
    const run = await readRun(id);
    if (!allowed(run, extra.owner)) return null;
    const content = typeof data === 'function' ? await data(await readStageFile(id, stage)) : data;
    await writeJson(runPath(id, FILES[stage]), content);
    if (Array.isArray(extra.candidates)) run.candidates = extra.candidates;
    if (typeof extra.moderator === 'string') run.moderator = extra.moderator.slice(0, 40);
    if (extra.source && typeof extra.source === 'object') run.source = { ...run.source, ...extra.source };
    return applyStage(id, run, stage, { status: 'done' }, { keepLater: extra.keepLater });
  });
}

// 刪除一次分析，依序：檢查編號和資料夾 → 記成已刪除（之後的寫入都拒絕）→ 停掉它所有進行中的工作 →
// 取消發佈 → 從分區拿掉 → 在它的寫入佇列裡刪掉整個資料夾（已經開始的寫入先寫完）
export async function deleteRun(id: string): Promise<void> {
  const dir = runPath(id);
  try {
    await stat(dir);
  } catch {
    throw new RunError('找不到這次分析', 404);
  }
  state.deleted.add(id);
  const { cancelAll } = await import('./stage-jobs.ts'); // stage-jobs.ts 也用到這個檔案：用的時候才載入，避免互相引用
  cancelAll(id);
  live.delete(id);
  const { unpublish } = await import('./publish-store.ts'); // publish-store.ts 也用到這個檔案：用的時候才載入，避免互相引用
  await unpublish(id);
  const { dropRun } = await import('./collection-store.ts');
  await dropRun(id);
  const prev = locks.get(id) || Promise.resolve();
  await prev.catch(() => {});
  await rm(dir, { recursive: true, force: true });
}

export async function recoverInterrupted(): Promise<number> {
  let n = 0;
  for (const item of await listRuns()) {
    if (item.unreadable) continue;
    const stuck = STAGES.filter((s) => item.stages?.[s]?.status === 'running');
    if (!stuck.length) continue;
    await withLock(item.id, async () => {
      let run = await readRun(item.id);
      for (const s of stuck)
        if (run.stages[s]?.status === 'running')
          (run = await applyStage(item.id, run, s, { status: 'failed', error: INTERRUPTED })), n++;
    });
  }
  return n;
}
