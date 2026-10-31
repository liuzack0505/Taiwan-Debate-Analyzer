// 網頁共用的小工具：呼叫 API、講者的標籤與顏色、進度文字。
import { MOD } from '../shared/segment.ts';
import type { Candidate, Progress } from '../shared/types.ts';

// 候選人的顏色刻意避開臺灣政黨的代表色（民進黨綠、國民黨藍、民眾黨白／青綠）
export const PALETTE = ['#6b4fa3', '#b0476a', '#3d6e8f', '#8a6a2f', '#7d5a91', '#4f7f6a', '#9a5b3c', '#5a6c9e'];
export const FN = ['acclaim', 'attack', 'defense', 'other'] as const;
export const FN_VAR: Record<string, string> = { acclaim: 'var(--acclaim)', attack: 'var(--attack)', defense: 'var(--defense)', other: 'var(--other)' };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api(method: string, url: string, body?: unknown): Promise<any> {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `伺服器回傳 ${r.status}`);
  return j;
}

export interface Who {
  id: string;
  label: string;
  short: string;
  color: string;
  name?: string;
  number?: number | null;
  mod?: boolean;
}

// 候選人的號次可能沒有（影片說明沒寫）：徽章改用發言順序，標籤只有名字
export function labeled(candidates: Candidate[]): (Who & { number: number | null; name: string })[] {
  return candidates.map((c, i) => {
    const name = String(c.name || '').trim();
    const num = c.number ?? null;
    return {
      id: c.id,
      number: num,
      name,
      label: num ? `${num}號${name ? ` ${name}` : ''}` : name || `候選人${i + 1}`,
      short: String(num ?? i + 1),
      color: PALETTE[i % PALETTE.length],
    };
  });
}

export function whoOf(candidates: Candidate[], id: string): Who {
  if (id === MOD) return { id: MOD, label: '主持人', short: '主持', color: 'var(--other)', mod: true };
  if (id === 'other') return { id, label: '其他', short: '其他', color: 'var(--other)', mod: true };
  if (id === 'trimmed') return { id, label: '略過內容', short: '略', color: 'var(--other)', mod: true };
  return labeled(candidates).find((x) => x.id === id) || { id, label: '未知', short: '?', color: 'var(--other)', mod: true };
}

export const STAGE_LABEL: Record<string, string> = { transcript: '抓字幕', speakers: '講者', analysis: '分類', summary: '政見摘要' };
export const STATE_LABEL: Record<string, string> = { pending: '待處理', running: '進行中', done: '完成', failed: '失敗' };
export const KIND_LABEL: Record<string, string> = { youtube: 'YouTube', paste: '貼上的逐字稿', sample: '範例資料' };
export const STAGES = ['transcript', 'speakers', 'analysis', 'summary'] as const;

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

// 逐字稿的來源（舊的紀錄是字幕或本機語音轉文字）
export const VIA_LABEL: Record<string, string> = {
  cloud: '雲端語音辨識（機器辨識，可能有錯字）',
  'cloud+reference': '對照逐字稿，時間或標點用影片的語音補',
  reference: '對照逐字稿',
  whisper: '語音轉文字（機器辨識，可能有錯字）',
};
