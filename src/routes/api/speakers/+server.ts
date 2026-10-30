import type { RequestHandler } from './$types';
import { assignment, type SpeakersData } from '#lib/server/assignment.ts';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { hasKey, identifyCandidates, SpeakerError, suggestMarks, type Found } from '#lib/server/speakers.ts';
import { getVideoMeta, type VideoMeta } from '#lib/server/videometa.ts';
import type { Candidate, Cue } from '#lib/shared/types.ts';

const MAX_SPEAKER_CUES = 6000;

interface Out {
  found: Found & { tier: number | null };
  meta: VideoMeta | null;
  warning: string | null;
}

// 找候選人（只有這一步用模型，幾秒鐘）並依影片說明的時間表產生建議的換人點；講者本身由使用者標記，不呼叫模型。
// 沒有金鑰或找不到候選人也照常完成（候選人是空的，使用者自己加）；warning 說明原因。
// 網頁關掉也照樣做完，有 runId 時結果照樣存進那筆分析
export const POST: RequestHandler = ({ request }) =>
  respond(
    async () => {
      const b = (await readBody(request)) || {};
      if (!Array.isArray(b.cues) || !b.cues.length || b.cues.length > MAX_SPEAKER_CUES) throw badBody(`cues 需為 1–${MAX_SPEAKER_CUES} 筆`);
      if (!b.cues.every((c: { text?: unknown; start?: unknown }) => typeof c?.text === 'string' && Number.isFinite(c.start))) throw badBody('cues 格式不對');
      // reuse：這筆分析在來源表單確認過的候選人與主持人（{ candidates, moderator, confirmed }）。
      // 有確認過的候選人就直接用，不再問模型；確認過但清單是空的（標題和說明已經找過了），只從逐字稿開頭找；舊的紀錄照原本的流程
      const find = async (reuse?: { candidates: Candidate[]; moderator?: string | null; confirmed: boolean }): Promise<Out> => {
        const videoId = typeof b.videoId === 'string' && /^[\w-]{11}$/.test(b.videoId) ? b.videoId : null;
        const meta = videoId ? await getVideoMeta(videoId) : null; // 說明裡的時間表要用來建議換人點
        if (reuse?.candidates?.length) return { found: { candidates: reuse.candidates, moderator: reuse.moderator ?? null, tier: null }, meta, warning: null };
        let found: Out['found'] = { candidates: [], moderator: null, tier: null };
        let warning: string | null = null;
        if (!hasKey()) warning = '沒有設定 OPENROUTER_API_KEY，所以沒有自動找候選人；請自己加入候選人';
        else {
          try {
            found = await identifyCandidates({ meta: reuse?.confirmed ? null : meta, cues: b.cues });
          } catch (e) {
            if (!(e instanceof SpeakerError)) throw e;
            warning = e.message; // 找不到人、模型輸出不能用、連不上 OpenRouter：都不擋住使用者
          }
        }
        return { found, meta, warning };
      };
      const build = (out: Out, cues: Cue[], saved?: Partial<SpeakersData>): SpeakersData => {
        const marks = suggestMarks({ description: out.meta?.description, cues, candidates: out.found.candidates, moderator: out.found.moderator });
        return assignment({
          candidates: out.found.candidates,
          marks,
          cues,
          saved: {
            tier: out.found.tier,
            moderator: out.found.moderator,
            usedMeta: Boolean(out.meta),
            meta: out.meta ? { title: out.meta.title, description: String(out.meta.description || '').slice(0, 10000) } : null,
            ...saved,
          },
        });
      };
      if (b.runId === undefined) {
        const out = await find();
        return { ...build(out, b.cues), warning: out.warning };
      }
      const got = await runs.getRun(b.runId); // 沒有這筆分析就 404／400
      const cues = got.transcript?.cues ?? b.cues;
      const reuse = { candidates: got.run.candidates, moderator: got.run.moderator, confirmed: Boolean(got.run.source.confirmed) };
      let warning: string | null = null;
      const result = await runs.recordStage(b.runId, 'speakers', async () => {
        const out = await find(reuse);
        warning = out.warning;
        const data = build(out, cues);
        return { result: data, data, extra: { candidates: data.candidates } };
      });
      return { ...result, runId: b.runId, warning };
    },
    { logAll: true }
  );
