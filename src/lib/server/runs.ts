// 每一次分析（run）存在 data/runs/<uuid>/ 裡（分區的清單在 data/collections.json，見 sections.ts）：run.json（來源、候選人、三個步驟的狀態）加上每個步驟完成時寫下的結果檔。
// 只用檔案系統，沒有資料庫。所有寫入都是先寫暫存檔再 rename（中途當掉不會留下寫一半的檔案），
// 同一個 run 的寫入排隊執行（狀態更新和結果不會互相覆蓋）。
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Candidate, Progress, Run, RunSource, SourceKind, StageName, StageState, StageStatus } from '../shared/types.ts';
import { state } from './state.ts';

// 預設放在啟動網站的資料夾（npm start / npm run dev 都在專案資料夾執行）裡的 data/；建置後的程式碼在 build/ 裡，不能用程式檔的位置算
export const dataDir = () => path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
// 每一筆分析的資料夾都在 data/runs/ 裡；資料夾不會因為分區改了而搬動
export const runsDir = () => path.join(dataDir(), 'runs');

export const STAGES: StageName[] = ['transcript', 'speakers', 'units', 'analysis', 'summary']; // 依序：抓逐字稿 → 講者 → 切分單位（使用者按了才做）→ Jev 分類 → 政見摘要（使用者要了才做）
export const STATUSES: StageStatus[] = ['pending', 'running', 'done', 'failed'];
export const SOURCE_KINDS: SourceKind[] = ['youtube', 'paste', 'sample'];
const FILES: Record<StageName, string> = { transcript: 'transcript.json', speakers: 'speakers.json', units: 'units.json', analysis: 'analysis.json', summary: 'summary.json' };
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

// 已經刪除的分析：被停下的工作之後還想寫入時會收到它（工作結束時用 logJobError 記錯誤，它不會印出來）
export class RunDeleted extends RunError {
  constructor() {
    super('這次分析已經刪除', 404);
  }
}

// 工作結束時記下預期之外的錯誤；分析被刪除而停下的工作不用記
export function logJobError(e: unknown): void {
  if (!(e instanceof RunDeleted)) console.error(e);
}

export const isRunId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);

// 只接受格式正確的 uuid，並確認算出來的路徑還在 data/runs 目錄裡面
function runPath(id: unknown, ...rest: string[]): string {
  if (!isRunId(id)) throw new RunError('不合法的分析編號', 400);
  const base = runsDir();
  const p = path.resolve(base, id, ...rest);
  if (p !== path.join(base, id) && !p.startsWith(path.join(base, id) + path.sep)) throw new RunError('不合法的路徑', 400);
  return p;
}

const locks = state.locks;
// 同一個 run 的操作排隊；不同 run 互不等待
function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(id) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => {
    if (state.deleted.has(id)) throw new RunDeleted();
    return fn();
  });
  locks.set(id, next);
  next.finally(() => locks.get(id) === next && locks.delete(id)).catch(() => {});
  return next;
}

// Windows 不允許 rename 蓋掉正被別人開著讀的檔案（EPERM/EBUSY/EACCES）：瀏覽器每 1.5 秒輪詢 GET /api/runs/:id 時，
// 分析存檔就會撞上。讀取通常只持續幾毫秒，所以短暫退讓後重試；超過就丟出最後的錯誤，並刪掉暫存檔。
// macOS/Linux 第一次就成功，沒有額外成本。rename / wait 是測試用的注入點
export const RENAME_RETRIES = 65; // 等待 5, 10, … 50 ms 之後固定 50 ms，合計約 3 秒
export const RENAME_RETRY_CODES = ['EPERM', 'EBUSY', 'EACCES'];
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface WriteOpts {
  rename?: (from: string, to: string) => Promise<unknown>;
  wait?: (ms: number) => Promise<unknown>;
}

export const writeJson = (file: string, data: unknown, opts?: WriteOpts) => writeAtomic(file, JSON.stringify(data, null, 1), opts);

async function writeAtomic(file: string, content: string, { rename: rn = rename, wait = sleep }: WriteOpts = {}): Promise<void> {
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
  if (!source || !SOURCE_KINDS.includes(source.kind as SourceKind)) throw new RunError(`source.kind 必須是 ${SOURCE_KINDS.join('、')}`);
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
  return run; // 新的分析不在任何分區裡（未歸類）
}

// 使用者貼的對照逐字稿原文（放在這筆分析的資料夾，「從這一步繼續」重試時不用再貼一次）
export function setReference(id: string, text: unknown): Promise<void> {
  return withLock(id, async () => {
    await readRun(id);
    await writeAtomic(runPath(id, 'reference.txt'), String(text));
  });
}
// 清空對照逐字稿（使用者把欄位清掉再重做）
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
// 網頁每 1.5 秒輪詢進度，如果每次都要讀檔、每個批次都要改寫 run.json，Windows 上讀檔會擋住存檔的 rename。
// 步驟開始時由 applyStage 建立、結束（done/failed）時刪除；伺服器重啟就沒了，那時 running 的步驟本來就會被標成中斷
const live = state.live;

// 只問記憶體，不碰任何檔案
export function liveProgress(id: string): { running: true; stage: StageName; progress: Progress | null | undefined } | { running: false } {
  const e = live.get(id);
  return e ? { running: true, stage: e.stage, progress: e.progress } : { running: false };
}

// 把記憶體裡的進度補進正在跑的步驟（不改傳進來的物件）
function withLive(id: string, run: Run): Run {
  const e = live.get(id);
  if (!e || run.stages?.[e.stage]?.status !== 'running') return run;
  return { ...run, stages: { ...run.stages, [e.stage]: { ...run.stages[e.stage], progress: e.progress } } };
}

// 完整資料：run.json 加上已經存在的各步驟結果檔
export interface FullRun {
  run: Run;
  transcript: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  speakers: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** 切分單位的結果（UnitsFile）；講者改過後可能有對不上目前輪次的舊項目 */
  units: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  analysis: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  summary: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  reference: string | null; // 使用者給的對照逐字稿原文（沒有就是 null）
}

// 這個編號的分析存在（資料夾在）：移到分區之前檢查
export async function runExists(id: unknown): Promise<boolean> {
  try {
    await stat(runPath(id));
    return true;
  } catch (e) {
    if (e instanceof RunError) throw e;
    return false;
  }
}

export async function getRun(id: string): Promise<FullRun> {
  const run = withLive(id, await readRun(id));
  const out = { run } as FullRun;
  for (const s of STAGES) {
    try {
      out[s] = JSON.parse(await readFile(runPath(id, FILES[s]), 'utf8'));
    } catch {
      out[s] = null;
    }
  }
  out.reference = await getReference(run.id);
  return out;
}

export interface RunSummary {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  source?: RunSource;
  candidates?: string[];
  stages?: Run['stages'];
  /** 發佈到 examples 了（刪除時會一起取消發佈） */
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

// 新的在前面。讀不了的資料夾不會讓整個清單失敗，標成 unreadable 放在最後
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
  const { readIndex } = await import('./publish.ts'); // 索引整份清單只讀一次
  const published = new Set((await readIndex().catch(() => [])).map((e) => e.id));
  for (const r of out) r.published = published.has(r.id);
  return out.sort((a, b) => (a.unreadable ? 1 : 0) - (b.unreadable ? 1 : 0) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function checkStage(stage: string): asserts stage is StageName {
  if (!STAGES.includes(stage as StageName)) throw new RunError(`未知的步驟「${stage}」，只能是 ${STAGES.join('、')}`);
}

// 狀態機（已在鎖裡）：running 記開始時間；done / failed 記結束時間；
// 某一步重新做完（done），後面所有步驟的結果作廢：狀態回到 pending、結果檔刪掉
export interface StagePatch {
  status: StageStatus;
  error?: string;
}

async function applyStage(id: string, run: Run, stage: StageName, patch: StagePatch, { keepLater = false }: { keepLater?: boolean } = {}): Promise<Run> {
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
    for (const later of STAGES.slice(STAGES.indexOf(stage) + 1)) {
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

// 同一步已經在跑、或後面的步驟正在跑時，不能再開始這一步（否則兩份工作會互相覆蓋）
export function setStage(id: string, stage: StageName, patch: StagePatch): Promise<Run> {
  return withLock(id, async () => {
    const run = await readRun(id);
    if (patch?.status === 'running') {
      const busy = STAGES.slice(STAGES.indexOf(stage)).find((s) => run.stages[s]?.status === 'running');
      if (busy) throw new RunError(busy === stage ? `「${stage}」這一步正在進行中` : `後面的「${busy}」還在進行中，請等它結束或先取消`, 409);
    }
    return applyStage(id, run, stage, patch);
  });
}

async function readStageFile(id: string, stage: StageName): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    return JSON.parse(await readFile(runPath(id, FILES[stage]), 'utf8'));
  } catch {
    return null;
  }
}

// 進行中的步驟回報進度：只更新記憶體，不排隊、不讀寫檔案。步驟不在跑（已結束或被取消）時什麼都不做
export async function setProgress(id: string, stage: StageName, progress: Progress | null | undefined): Promise<void> {
  const e = live.get(id);
  if (e && e.stage === stage) e.progress = progress;
}

// 在鎖裡讀出某步驟的結果檔（沒有就是 null），交給 fn 算出新內容再寫回；不改步驟狀態。
// 分析中途存部分結果、使用者改類別都走這裡，所以兩邊不會互相蓋掉
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function updateStageFile(id: string, stage: StageName, fn: (cur: any) => unknown): Promise<unknown> {
  checkStage(stage);
  return withLock(id, async () => {
    await readRun(id);
    const next = await fn(await readStageFile(id, stage));
    if (next === undefined) return null;
    await writeJson(runPath(id, FILES[stage]), next);
    return next;
  });
}

// 和 updateStageFile 一樣，但只在這個步驟還是 running 的時候才寫：前面的步驟重新做完會把後面的步驟重設成 pending、刪掉結果檔，
// 那時背景工作不能再把結果寫回去。步驟不在跑就什麼都不寫，回傳 null
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function updateStageFileWhileRunning(id: string, stage: StageName, fn: (cur: any) => unknown): Promise<unknown> {
  checkStage(stage);
  return withLock(id, async () => {
    const run = await readRun(id);
    if (run.stages[stage]?.status !== 'running') return null;
    const next = await fn(await readStageFile(id, stage));
    if (next === undefined) return null;
    await writeJson(runPath(id, FILES[stage]), next);
    return next;
  });
}

// 只在這個步驟還是 running 的時候改它的狀態（done / failed）：背景工作結束時用，
// 前面的步驟重新做完、這個步驟已經被重設成 pending 時什麼都不改，回傳 false
export function setStageWhileRunning(id: string, stage: StageName, patch: StagePatch): Promise<boolean> {
  return withLock(id, async () => {
    const run = await readRun(id);
    if (run.stages[stage]?.status !== 'running') return false;
    await applyStage(id, run, stage, patch);
    return true;
  });
}

export function discardStageFile(id: string, stage: StageName): Promise<void> {
  checkStage(stage);
  return withLock(id, async () => {
    await readRun(id);
    await rm(runPath(id, FILES[stage]), { force: true });
  });
}

// 存下某個步驟的結果並標成 done（同一個鎖裡做完，不會有「有結果卻不是 done」的瞬間）。
// extra 可以順便更新 run.json 的來源標題、候選人
export interface StageExtra {
  candidates?: Candidate[];
  moderator?: string;
  source?: Partial<RunSource>;
  /** 後面的步驟不作廢（分析只重做回應、沒有重新分類時：政見摘要只用類別，還是對的） */
  keepLater?: boolean;
}

export function completeStage(id: string, stage: StageName, data: unknown, extra: StageExtra = {}): Promise<Run> {
  checkStage(stage);
  return withLock(id, async () => {
    const run = await readRun(id);
    if (typeof data === 'function') data = await data(await readStageFile(id, stage)); // 在鎖裡才決定內容（例如保留使用者剛改的類別）
    await writeJson(runPath(id, FILES[stage]), data);
    if (Array.isArray(extra.candidates)) run.candidates = extra.candidates;
    if (typeof extra.moderator === 'string') run.moderator = extra.moderator.slice(0, 40);
    if (extra.source && typeof extra.source === 'object') run.source = { ...run.source, ...extra.source };
    return applyStage(id, run, stage, { status: 'done' }, { keepLater: extra.keepLater });
  });
}

// 在一個步驟外面包一層紀錄：開始時標 running；work() 成功就存結果並標 done；
// 失敗（包含用戶端中斷、被取消）就標 failed 並記下原因，再把錯誤原樣丟出去。
// work() 回傳 { result, data, extra }：result 是呼叫端要的回傳值，data 是存進結果檔的內容，extra 同 completeStage。
export async function recordStage<R>(id: string, stage: StageName, work: () => Promise<{ result: R; data: unknown; extra?: StageExtra }>, { signal }: { signal?: AbortSignal } = {}): Promise<R> {
  await setStage(id, stage, { status: 'running' });
  try {
    const { result, data, extra } = await work();
    await completeStage(id, stage, data, extra);
    return result;
  } catch (e) {
    await setStage(id, stage, { status: 'failed', error: signal?.aborted ? '已取消' : (e as Error).message }).catch(() => {});
    throw e;
  }
}

// 刪除一次分析，依序：檢查編號和資料夾 → 記成已刪除（之後的寫入都拒絕）→ 停掉它所有進行中的工作 →
// 取消發佈 → 從分區拿掉 → 在它的寫入佇列裡刪掉整個資料夾（已經開始的寫入先寫完）。讀不了的分析也可以刪
export async function deleteRun(id: string): Promise<void> {
  const dir = runPath(id);
  try {
    await stat(dir);
  } catch {
    throw new RunError('找不到這次分析', 404);
  }
  state.deleted.add(id);
  for (const jobs of [state.transcriptionJobs, state.speakerJobs, state.unitJobs, state.analysisJobs, state.summaryJobs]) {
    jobs.get(id)?.abort.abort();
    jobs.delete(id);
  }
  live.delete(id);
  const { unpublish } = await import('./publish.ts'); // publish.ts 也用到這個檔案：用的時候才載入，避免互相引用
  await unpublish(id);
  const { dropRun } = await import('./collections.ts');
  await dropRun(id);
  const prev = locks.get(id) || Promise.resolve();
  await prev.catch(() => {});
  await rm(dir, { recursive: true, force: true });
}

// 伺服器啟動時：上次被中斷（還停在 running）的步驟改成 failed，才能重新做
export async function recoverInterrupted(): Promise<number> {
  let n = 0;
  for (const item of await listRuns()) {
    if (item.unreadable) continue;
    const stuck = STAGES.filter((s) => item.stages?.[s]?.status === 'running');
    if (!stuck.length) continue;
    await withLock(item.id, async () => {
      let run = await readRun(item.id);
      for (const s of stuck) if (run.stages[s]?.status === 'running') (run = await applyStage(item.id, run, s, { status: 'failed', error: INTERRUPTED })), n++;
    });
  }
  return n;
}
