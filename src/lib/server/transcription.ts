// 轉錄是伺服器上的背景工作（和 Jev 分析一樣）：由一次請求啟動，馬上回傳這筆的編號，之後不依賴任何瀏覽器連線。
// 進度只放在記憶體（GET /api/runs/:id/progress 讀得到），結果存進 data/<uuid>/transcript.json。
// 關掉網頁不會停止它；只有使用者按取消（cancelTranscription）或伺服器被停掉才會停。
import type { Candidate } from '../shared/types.ts';
import { badBody } from './http.ts';
import * as runs from './runs.ts';
import { buildTranscript } from './source.ts';
import { state } from './state.ts';
import { getVideoMeta } from './videometa.ts';
import { parseVideoId } from './youtube.ts';

const jobs = state.transcriptionJobs; // runId -> { abort }
export const isTranscribing = (runId: string) => jobs.has(runId);

const MAX_SAVED_CANDIDATES = 12;

// 使用者確認過的候選人 → 存進紀錄的格式（id 依順序給 c1、c2…；名字去空白、不重複、最多 12 位；號次可不填）
export function confirmedCandidates(list: unknown): Candidate[] {
  if (!Array.isArray(list) || list.length > MAX_SAVED_CANDIDATES) throw badBody('candidates 格式不對');
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of list) {
    const name = typeof c?.name === 'string' ? c.name.trim().slice(0, 40) : '';
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const num = Number(c.number);
    out.push({ id: `c${out.length + 1}`, number: Number.isInteger(num) && num >= 1 && num <= 99 ? num : null, name });
  }
  return out;
}
export const cleanModerator = (m: unknown): string | null => (typeof m === 'string' && m.trim() ? m.trim().slice(0, 40) : null);

export interface TranscriptRequest {
  url?: unknown;
  reference?: unknown;
  candidates?: unknown;
  moderator?: unknown;
  runId?: unknown;
}

// 影片網址（必填）＋選填的對照逐字稿＋使用者確認過的候選人與主持人。
// 沒帶 runId 就建立新的分析；帶 runId（從這一步繼續）時，網址、對照逐字稿、候選人沒帶的就用紀錄裡存的。
// 檢查都通過、步驟標成進行中之後就回傳 { runId, run }，轉錄在背景繼續
export async function startTranscription(b: TranscriptRequest): Promise<{ runId: string; run: runs.FullRun['run'] }> {
  const got = b.runId !== undefined ? await runs.getRun(b.runId as string) : null;
  const url = b.url ?? got?.run.source.url;
  if (!parseVideoId(url)) throw badBody('看不出這是 YouTube 影片網址');
  const reference = b.reference !== undefined ? String(b.reference ?? '') : got ? ((await runs.getReference(got.run.id)) ?? '') : '';
  const candidates = b.candidates !== undefined ? confirmedCandidates(b.candidates) : (got?.run.candidates ?? []);
  const moderator = b.moderator !== undefined ? cleanModerator(b.moderator) : (got?.run.moderator ?? null);
  if (got && jobs.has(got.run.id)) throw new runs.RunError('這筆的轉錄正在進行中', 409);
  // 新的分析一開始就記下影片代號和標題（標題通常已經在找候選人時讀過，這裡用快取），轉錄進行中頁面才有縮圖和標題
  const videoId = parseVideoId(url)!;
  const meta = got ? null : await getVideoMeta(videoId);
  const runId = got ? got.run.id : (await runs.createRun({ source: { kind: 'youtube', url: String(url), videoId, ...(meta?.title ? { title: meta.title } : {}) }, candidates, moderator })).id;
  if (reference.trim()) await runs.setReference(runId, reference);
  else if (b.reference !== undefined && got) await runs.clearReference(runId); // 重做時把欄位清掉：不再用舊的對照逐字稿
  await runs.setStage(runId, 'transcript', { status: 'running' }); // 已在進行中會丟 409，不會開第二份工作

  const ac = new AbortController();
  jobs.set(runId, { abort: ac });
  const work = async () => {
    const r = await buildTranscript({
      url,
      reference,
      candidates,
      moderator,
      onProgress: (p) => void runs.setProgress(runId, 'transcript', p),
      signal: ac.signal,
    });
    if (r.cost) console.log(`語音辨識花費約 US$${r.cost.toFixed(3)}（${r.via}）`);
    const data = { videoId: r.videoId, title: r.title, lang: 'zh', auto: r.via === 'cloud', via: r.via, cues: r.cues, ...(r.voices.length ? { voices: r.voices } : {}) };
    await runs.completeStage(runId, 'transcript', data, {
      // 和原本一樣：沒有標題時存 null
      source: { videoId: r.videoId, title: r.title as string, confirmed: true, reference: r.reference ?? undefined },
      candidates,
      ...(moderator ? { moderator } : {}),
    });
  };
  work()
    .catch((e: Error) => {
      if (!ac.signal.aborted) console.error(e);
      return runs.setStage(runId, 'transcript', { status: 'failed', error: ac.signal.aborted ? '已取消' : e.message });
    })
    .catch((e) => console.error(e))
    .finally(() => jobs.delete(runId));
  return { runId, run: (await runs.getRun(runId)).run };
}

export function cancelTranscription(runId: string): void {
  const job = jobs.get(runId);
  if (!job) throw new runs.RunError('這筆沒有正在進行的轉錄', 404);
  job.abort.abort();
}
