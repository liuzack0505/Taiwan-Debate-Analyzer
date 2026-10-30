// 每一次分析（run）存在 data/<uuid>/ 裡：run.json（來源、候選人、三個步驟的狀態）加上每個步驟完成時寫下的結果檔。
// 只用檔案系統，沒有資料庫。所有寫入都是先寫暫存檔再 rename（中途當掉不會留下寫一半的檔案），
// 同一個 run 的寫入排隊執行（狀態更新和結果不會互相覆蓋）。
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const dataDir = () => path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));

export const STAGES = ['transcript', 'speakers', 'analysis']; // 依序：抓逐字稿 → 切分講者與校正 → Jev 分類
export const STATUSES = ['pending', 'running', 'done', 'failed'];
export const SOURCE_KINDS = ['youtube', 'paste', 'sample'];
const FILES = { transcript: 'transcript.json', speakers: 'speakers.json', analysis: 'analysis.json' };
const VERSION = 1;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const INTERRUPTED = '伺服器重新啟動，這一步被中斷';

export class RunError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const isRunId = (id) => typeof id === 'string' && UUID.test(id);

// 只接受格式正確的 uuid，並確認算出來的路徑還在 data 目錄裡面
function runPath(id, ...rest) {
  if (!isRunId(id)) throw new RunError('不合法的分析編號', 400);
  const base = dataDir();
  const p = path.resolve(base, id, ...rest);
  if (p !== path.join(base, id) && !p.startsWith(path.join(base, id) + path.sep)) throw new RunError('不合法的路徑', 400);
  return p;
}

const locks = new Map();
// 同一個 run 的操作排隊；不同 run 互不等待
function withLock(id, fn) {
  const prev = locks.get(id) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(id, next);
  next.finally(() => locks.get(id) === next && locks.delete(id)).catch(() => {});
  return next;
}

// Windows 不允許 rename 蓋掉正被別人開著讀的檔案（EPERM/EBUSY/EACCES）：瀏覽器每 1.5 秒輪詢 GET /api/runs/:id 時，
// 分析存檔就會撞上。讀取通常只持續幾毫秒，所以短暫退讓後重試；超過就丟出最後的錯誤，並刪掉暫存檔。
// macOS/Linux 第一次就成功，沒有額外成本。rename / wait 是測試用的注入點
export const RENAME_RETRIES = 65; // 等待 5, 10, … 50 ms 之後固定 50 ms，合計約 3 秒
export const RENAME_RETRY_CODES = ['EPERM', 'EBUSY', 'EACCES'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const writeJson = (file, data, opts) => writeAtomic(file, JSON.stringify(data, null, 1), opts);

async function writeAtomic(file, content, { rename: rn = rename, wait = sleep } = {}) {
  const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  await writeFile(tmp, content);
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        await rn(tmp, file);
        return;
      } catch (e) {
        if (attempt >= RENAME_RETRIES || !RENAME_RETRY_CODES.includes(e.code)) throw e;
        await wait(Math.min(5 * (attempt + 1), 50));
      }
    }
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

async function readRun(id) {
  let raw;
  try {
    raw = await readFile(runPath(id, 'run.json'), 'utf8');
  } catch (e) {
    if (e instanceof RunError) throw e;
    throw new RunError('找不到這次分析', 404);
  }
  let run;
  try {
    run = JSON.parse(raw);
  } catch {
    throw new RunError('這次分析的紀錄檔壞了', 500);
  }
  if (run?.version !== VERSION || run.id !== id || !run.stages) throw new RunError('這次分析的紀錄格式不認得', 500);
  return run;
}

const now = () => new Date().toISOString();
const fresh = () => ({ status: 'pending' });

export async function createRun({ source, candidates = [], moderator = null } = {}) {
  if (!source || !SOURCE_KINDS.includes(source.kind)) throw new RunError(`source.kind 必須是 ${SOURCE_KINDS.join('、')}`);
  const id = randomUUID();
  const t = now();
  const run = {
    version: VERSION,
    id,
    createdAt: t,
    updatedAt: t,
    source: {
      kind: source.kind,
      ...(source.url ? { url: String(source.url).slice(0, 500) } : {}),
      ...(source.videoId ? { videoId: String(source.videoId).slice(0, 20) } : {}),
      ...(source.title ? { title: String(source.title).slice(0, 300) } : {}),
    },
    candidates: Array.isArray(candidates) ? candidates : [],
    ...(moderator ? { moderator: String(moderator).slice(0, 40) } : {}),
    stages: Object.fromEntries(STAGES.map((s) => [s, fresh()])),
  };
  await mkdir(runPath(id), { recursive: true });
  await writeJson(runPath(id, 'run.json'), run);
  return run;
}

// 使用者貼的對照逐字稿原文（放在這筆分析的資料夾，「從這一步繼續」重試時不用再貼一次）
export function setReference(id, text) {
  return withLock(id, async () => {
    await readRun(id);
    await writeAtomic(runPath(id, 'reference.txt'), String(text));
  });
}
export async function getReference(id) {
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
const live = new Map();

// 只問記憶體，不碰任何檔案
export function liveProgress(id) {
  const e = live.get(id);
  return e ? { running: true, stage: e.stage, progress: e.progress } : { running: false };
}

// 把記憶體裡的進度補進正在跑的步驟（不改傳進來的物件）
function withLive(id, run) {
  const e = live.get(id);
  if (!e || run.stages?.[e.stage]?.status !== 'running') return run;
  return { ...run, stages: { ...run.stages, [e.stage]: { ...run.stages[e.stage], progress: e.progress } } };
}

// 完整資料：run.json 加上已經存在的各步驟結果檔
export async function getRun(id) {
  const run = withLive(id, await readRun(id));
  const out = { run };
  for (const s of STAGES) {
    try {
      out[s] = JSON.parse(await readFile(runPath(id, FILES[s]), 'utf8'));
    } catch {
      out[s] = null;
    }
  }
  return out;
}

const summary = (run) => ({
  id: run.id,
  createdAt: run.createdAt,
  updatedAt: run.updatedAt,
  source: run.source,
  candidates: (run.candidates || []).map((c) => c.name).filter(Boolean),
  stages: run.stages,
});

// 新的在前面。讀不了的資料夾不會讓整個清單失敗，標成 unreadable 放在最後
export async function listRuns() {
  let names = [];
  try {
    names = await readdir(dataDir());
  } catch {
    return [];
  }
  const out = [];
  for (const id of names.filter(isRunId)) {
    try {
      out.push(summary(withLive(id, await readRun(id))));
    } catch (e) {
      out.push({ id, unreadable: true, error: e.message });
    }
  }
  return out.sort((a, b) => (a.unreadable ? 1 : 0) - (b.unreadable ? 1 : 0) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function checkStage(stage) {
  if (!STAGES.includes(stage)) throw new RunError(`未知的步驟「${stage}」，只能是 ${STAGES.join('、')}`);
}

// 狀態機（已在鎖裡）：running 記開始時間；done / failed 記結束時間；
// 某一步重新做完（done），後面所有步驟的結果作廢：狀態回到 pending、結果檔刪掉
async function applyStage(id, run, stage, patch) {
  checkStage(stage);
  const status = patch?.status;
  if (!STATUSES.includes(status)) throw new RunError(`status 必須是 ${STATUSES.join('、')}`);
  const t = now();
  const cur = run.stages[stage] || fresh();
  const next = { status };
  if (status === 'running') next.startedAt = t;
  else if (status === 'done' || status === 'failed') {
    if (cur.startedAt) next.startedAt = cur.startedAt;
    next.finishedAt = t;
  }
  if (status === 'failed') next.error = String(patch.error || '失敗').slice(0, 500);
  run.stages[stage] = next;
  if (status === 'done') {
    for (const later of STAGES.slice(STAGES.indexOf(stage) + 1)) {
      run.stages[later] = fresh();
      await rm(runPath(id, FILES[later]), { force: true });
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
export function setStage(id, stage, patch) {
  return withLock(id, async () => {
    const run = await readRun(id);
    if (patch?.status === 'running') {
      const busy = STAGES.slice(STAGES.indexOf(stage)).find((s) => run.stages[s]?.status === 'running');
      if (busy) throw new RunError(busy === stage ? `「${stage}」這一步正在進行中` : `後面的「${busy}」還在進行中，請等它結束或先取消`, 409);
    }
    return applyStage(id, run, stage, patch);
  });
}

async function readStageFile(id, stage) {
  try {
    return JSON.parse(await readFile(runPath(id, FILES[stage]), 'utf8'));
  } catch {
    return null;
  }
}

// 進行中的步驟回報進度：只更新記憶體，不排隊、不讀寫檔案。步驟不在跑（已結束或被取消）時什麼都不做
export async function setProgress(id, stage, progress) {
  const e = live.get(id);
  if (e && e.stage === stage) e.progress = progress;
}

// 在鎖裡讀出某步驟的結果檔（沒有就是 null），交給 fn 算出新內容再寫回；不改步驟狀態。
// 分析中途存部分結果、使用者改類別都走這裡，所以兩邊不會互相蓋掉
export function updateStageFile(id, stage, fn) {
  checkStage(stage);
  return withLock(id, async () => {
    await readRun(id);
    const next = await fn(await readStageFile(id, stage));
    if (next === undefined) return null;
    await writeJson(runPath(id, FILES[stage]), next);
    return next;
  });
}

export function discardStageFile(id, stage) {
  checkStage(stage);
  return withLock(id, async () => {
    await readRun(id);
    await rm(runPath(id, FILES[stage]), { force: true });
  });
}

// 存下某個步驟的結果並標成 done（同一個鎖裡做完，不會有「有結果卻不是 done」的瞬間）。
// extra 可以順便更新 run.json 的來源標題、候選人
export function completeStage(id, stage, data, extra = {}) {
  checkStage(stage);
  return withLock(id, async () => {
    const run = await readRun(id);
    if (typeof data === 'function') data = await data(await readStageFile(id, stage)); // 在鎖裡才決定內容（例如保留使用者剛改的類別）
    await writeJson(runPath(id, FILES[stage]), data);
    if (Array.isArray(extra.candidates)) run.candidates = extra.candidates;
    if (typeof extra.moderator === 'string') run.moderator = extra.moderator.slice(0, 40);
    if (extra.source && typeof extra.source === 'object') run.source = { ...run.source, ...extra.source };
    return applyStage(id, run, stage, { status: 'done' });
  });
}

// 在一個步驟外面包一層紀錄：開始時標 running；work() 成功就存結果並標 done；
// 失敗（包含用戶端中斷、被取消）就標 failed 並記下原因，再把錯誤原樣丟出去。
// work() 回傳 { result, data, extra }：result 是呼叫端要的回傳值，data 是存進結果檔的內容，extra 同 completeStage。
export async function recordStage(id, stage, work, { signal } = {}) {
  await setStage(id, stage, { status: 'running' });
  try {
    const { result, data, extra } = await work();
    await completeStage(id, stage, data, extra);
    return result;
  } catch (e) {
    await setStage(id, stage, { status: 'failed', error: signal?.aborted ? '已取消' : e.message }).catch(() => {});
    throw e;
  }
}

// 伺服器啟動時：上次被中斷（還停在 running）的步驟改成 failed，才能重新做
export async function recoverInterrupted() {
  let n = 0;
  for (const item of await listRuns()) {
    if (item.unreadable) continue;
    const stuck = STAGES.filter((s) => item.stages[s]?.status === 'running');
    if (!stuck.length) continue;
    await withLock(item.id, async () => {
      let run = await readRun(item.id);
      for (const s of stuck) if (run.stages[s]?.status === 'running') (run = await applyStage(item.id, run, s, { status: 'failed', error: INTERRUPTED })), n++;
    });
  }
  return n;
}
