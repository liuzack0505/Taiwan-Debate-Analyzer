import { laterStages } from '#lib/definition/stages.ts';
import type { Run } from '#lib/definition/type/run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import { badBody } from '../http.ts';
import * as runs from '../runs.ts';
import { buildTranscript } from './source.ts';
import { startJob } from '../stage-jobs.ts';
import { getVideoMeta } from '../youtube/videometa.ts';
import { parseVideoId } from '#lib/rule/youtube.ts';

const MAX_SAVED_CANDIDATES = 12;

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
export const cleanModerator = (m: unknown): string | null =>
  typeof m === 'string' && m.trim() ? m.trim().slice(0, 40) : null;

export interface TranscriptRequest {
  url?: unknown;
  reference?: unknown;
  candidates?: unknown;
  moderator?: unknown;
  runId?: unknown;
}

export async function startTranscription(b: TranscriptRequest): Promise<{ runId: string; run: Run }> {
  const got = b.runId !== undefined ? await runs.getRun(b.runId as string) : null;
  const url = b.url ?? got?.run.source.url;
  if (!parseVideoId(url)) throw badBody('看不出這是 YouTube 影片網址');
  const reference =
    b.reference !== undefined ? String(b.reference ?? '') : got ? ((await runs.getReference(got.run.id)) ?? '') : '';
  const candidates = b.candidates !== undefined ? confirmedCandidates(b.candidates) : (got?.run.candidates ?? []);
  const moderator = b.moderator !== undefined ? cleanModerator(b.moderator) : (got?.run.moderator ?? null);
  // 新的分析一開始就記下影片代號和標題（標題通常已經在找候選人時讀過，這裡用快取），轉錄進行中頁面才有縮圖和標題
  const videoId = parseVideoId(url)!;
  const meta = got ? null : await getVideoMeta(videoId);
  const runId = got
    ? got.run.id
    : (
        await runs.createRun({
          source: { kind: 'youtube', url: String(url), videoId, ...(meta?.title ? { title: meta.title } : {}) },
          candidates,
          moderator,
        })
      ).id;
  const run = await startJob(runId, 'transcript', {
    // 標成進行中之後才改對照逐字稿：別的步驟在跑（409）時什麼都不改。
    // 重做：後面的步驟一開始就作廢（不等轉錄做完），和網頁一致
    prepare: async (job) => {
      if (got) for (const later of laterStages('transcript')) await job.reset(later);
      if (reference.trim()) await runs.setReference(runId, reference);
      else if (b.reference !== undefined && got) await runs.clearReference(runId); // 重做時把欄位清掉：不再用舊的對照逐字稿
    },
    work: async (job) => {
      const r = await buildTranscript({
        url,
        reference,
        candidates,
        moderator,
        onProgress: (p) => void job.progress(p),
        signal: job.signal,
      });
      if (r.cost) console.log(`語音辨識花費約 US$${r.cost.toFixed(3)}（${r.via}）`);
      const data = {
        videoId: r.videoId,
        title: r.title,
        lang: 'zh',
        auto: r.via === 'cloud',
        via: r.via,
        cues: r.cues,
        ...(r.voices.length ? { voices: r.voices } : {}),
      };
      await job.finish(data, {
        // 沒有標題時存 null
        source: { videoId: r.videoId, title: r.title as string, confirmed: true, reference: r.reference ?? undefined },
        candidates,
        ...(moderator ? { moderator } : {}),
      });
    },
  });
  return { runId, run };
}
