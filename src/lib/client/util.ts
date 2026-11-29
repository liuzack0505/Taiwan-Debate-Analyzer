// 網頁共用的小工具：呼叫 API、講者的標籤與顏色、進度文字。
import { ROLE_NAME } from '../shared/candidates.ts';
import { MOD } from '../shared/segment.ts';
import type { Candidate, Progress } from '../shared/types.ts';

// 候選人的顏色（設計稿的降低飽和度色票）刻意避開臺灣政黨的代表色（民進黨綠、國民黨藍、民眾黨白／青綠）
export const PALETTE = ['#8b7bab', '#b8829a', '#6f93ab', '#a39a7a', '#8f8aa8', '#a98d8d', '#9c8f7a', '#7f93a3'];
export const FN = ['acclaim', 'attack', 'defense', 'other'] as const;
export const FN_VAR: Record<string, string> = { acclaim: 'var(--acclaim)', attack: 'var(--attack)', defense: 'var(--defense)', other: 'var(--other)' };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<any> {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `伺服器回傳 ${r.status}`);
  return j;
}

export interface Who {
  id: string;
  label: string;
  short: string;
  color: string;
  /** 畫面上的名字：候選人的姓名（沒有就用標籤），其他講者用 ROLE_NAME（主持人、媒體提問人、略過內容）。元件直接印它 */
  displayName: string;
  name?: string;
  number?: number | null;
  /** 不是候選人（主持人、媒體提問人、略過內容、未知）：灰色、不加號次 */
  role?: boolean;
}

// 候選人的號次可能沒有（影片說明沒寫）：徽章改用發言順序，標籤只有名字
export function labeled(candidates: Candidate[]): (Who & { number: number | null; name: string })[] {
  return candidates.map((c, i) => {
    const name = String(c.name || '').trim();
    const num = c.number ?? null;
    const label = num ? `${num}號${name ? ` ${name}` : ''}` : name || `候選人${i + 1}`;
    return {
      id: c.id,
      number: num,
      name,
      displayName: name || label,
      label,
      short: String(num ?? i + 1),
      color: PALETTE[i % PALETTE.length],
    };
  });
}

const GRAY = '#9a9ea8';
export function whoOf(candidates: Candidate[], id: string): Who {
  if (id === MOD) return { id: MOD, label: ROLE_NAME.mod, displayName: ROLE_NAME.mod, short: '主持', color: GRAY, role: true };
  if (id === 'other') return { id, label: ROLE_NAME.other, displayName: ROLE_NAME.other, short: '提問', color: GRAY, role: true };
  if (id === 'trimmed') return { id, label: ROLE_NAME.trimmed, displayName: ROLE_NAME.trimmed, short: '略', color: GRAY, role: true };
  return labeled(candidates).find((x) => x.id === id) || { id, label: '未知', displayName: '未知', short: '?', color: GRAY, role: true };
}

export const STAGE_LABEL: Record<string, string> = { transcript: '影片來源', speakers: '講者與段落', units: '切分單位', analysis: '逐句分類', summary: '政見摘要' };
export const STATE_LABEL: Record<string, string> = { pending: '待處理', running: '進行中', done: '完成', failed: '失敗' };
export const KIND_LABEL: Record<string, string> = { youtube: 'YouTube', paste: '貼上的逐字稿', sample: '範例資料' };
export const STAGES = ['transcript', 'speakers', 'units', 'analysis', 'summary'] as const;

const mb = (n: number) => `${(n / 1048576).toFixed(0)} MB`;
const pct = (p: Progress) => (p.total ? `${Math.round(((p.done ?? 0) / p.total) * 100)}%` : '');
export function progressText(p: Progress | null | undefined): string {
  if (!p) return '轉錄開始中…';
  if (p.stage === 'ytdlp') return `第一次使用，正在下載音訊工具（${mb(p.done ?? 0)}）`;
  if (p.stage === 'audio') return `下載影片音檔中 ${pct(p)}${p.total ? `（${mb(p.done ?? 0)}/${mb(p.total)}）` : ''}`;
  if (p.stage === 'chunks') return `語音轉文字中 ${p.done} / ${p.total} 段，長影片需要幾分鐘（可以關掉網頁，伺服器會繼續做）`;
  if (p.stage === 'align') return '對齊對照逐字稿和影片的語音中…';
  return '處理中…';
}

// 逐字稿的來源
export const VIA_LABEL: Record<string, string> = {
  cloud: '雲端語音辨識（機器辨識，可能有錯字）',
  'cloud+reference': '對照逐字稿，時間或標點用影片的語音補',
  reference: '對照逐字稿',
};

// ---------- 畫面上的五個步驟（和伺服器記的五個步驟一一對應）----------
// 影片來源 = transcript；逐句分類 = analysis，分析結果在逐句分類這一頁的下面
export const STEP_IDS = ['source', 'speakers', 'units', 'analysis', 'summary'] as const;
export type StepId = (typeof STEP_IDS)[number];
export const STEP_LABEL: Record<StepId, string> = { source: '影片來源', speakers: '講者與段落', units: '切分單位', analysis: '逐句分類', summary: '政見摘要' };
const STEP_STAGE: Record<StepId, (typeof STAGES)[number]> = { source: 'transcript', speakers: 'speakers', units: 'units', analysis: 'analysis', summary: 'summary' };

type StageStatus = 'pending' | 'running' | 'done' | 'failed';
export interface StepState {
  id: StepId;
  label: string;
  done: boolean; // 這一步做完了
  open: boolean; // 現在看的是這一步
  overlay: 'running' | 'failed' | null;
}
export interface RunLike {
  stages?: Record<string, { status?: string } | undefined>;
}

const statusOf = (run: RunLike | undefined, stage: (typeof STAGES)[number]): StageStatus => (run?.stages?.[stage]?.status as StageStatus) ?? 'pending';

// 五個步驟的狀態（首頁的卡片和步驟列共用，兩邊不會不一致）。open 是現在看的步驟，沒有就是 null
export function stepStates(run: RunLike | undefined, open: StepId | null = null): StepState[] {
  return STEP_IDS.map((id) => {
    const status = statusOf(run, STEP_STAGE[id]);
    return {
      id,
      label: STEP_LABEL[id],
      done: status === 'done',
      open: id === open,
      overlay: status === 'running' ? 'running' : status === 'failed' ? 'failed' : null,
    };
  });
}

// 沒指定步驟時看哪一步：第一個還沒做完的；全部做完就看最後一步（政見摘要），分析結果在第 4 步
export function defaultStep(run: RunLike | undefined): StepId {
  return stepStates(run).find((s) => !s.done)?.id ?? 'summary';
}

// 網址的 ?step=：認得的五個值；舊的 results（分析結果）就是現在的逐句分類
export function parseStep(v: unknown): StepId | null {
  if (v === 'results') return 'analysis';
  return (STEP_IDS as readonly string[]).includes(v as string) ? (v as StepId) : null;
}

/** 第 4 步結果的分頁：統計、單位、討論點 */
export const RESULTS_TABS = ['stats', 'units', 'points'] as const;
export type ResultsTab = (typeof RESULTS_TABS)[number];
// 網址的 ?tab=：不認得就是統計
export const parseTab = (v: unknown): ResultsTab => ((RESULTS_TABS as readonly string[]).includes(v as string) ? (v as ResultsTab) : 'stats');

// 首頁卡片上的一句狀態：全部完成、哪一步失敗或進行中，不然就是做到第幾步
export function tileStatus(steps: StepState[]): { text: string; tone: 'done' | 'running' | 'failed' | 'todo' } {
  const failed = steps.find((s) => s.overlay === 'failed');
  if (failed) return { text: `${failed.label}失敗，可以接續`, tone: 'failed' };
  const running = steps.find((s) => s.overlay === 'running');
  if (running) return { text: `${running.label}進行中`, tone: 'running' };
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return { text: '全部完成', tone: 'done' };
  return { text: `已完成 ${n} / ${steps.length} 步`, tone: n ? 'done' : 'todo' };
}

// 重做某一步之前要不要先問：後面有做完的步驟（會作廢）、影片來源（音訊會再送出）、講者與段落（會丟掉使用者標的候選人和換人點）。不用問就回 null
const LATER_STAGES: Record<string, readonly (typeof STAGES)[number][]> = {
  source: ['speakers', 'units', 'analysis', 'summary'],
  speakers: ['units', 'analysis', 'summary'],
  units: ['analysis', 'summary'],
  analysis: ['summary'],
  summary: [],
};
export function redoWarning(id: StepId, run: RunLike | undefined): string | null {
  const parts: string[] = [];
  if (id === 'source') parts.push('影片的音訊會再送一次到語音辨識服務');
  const later = (LATER_STAGES[id] ?? []).filter((st) => statusOf(run, st) === 'done');
  if (later.length) parts.push(`後面已完成的步驟（${later.map((st) => STAGE_LABEL[st]).join('、')}）會作廢`);
  return parts.length ? `${parts.join('，')}，要繼續嗎？` : null;
}
