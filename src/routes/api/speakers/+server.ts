import type { RequestHandler } from './$types';
import { assignment } from '#lib/server/assignment.ts';
import type { SpeakersFile } from '#lib/shared/saved-run.ts';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { refreshUnitsStage } from '#lib/server/units.ts';
import { mockMode, ModelCallError, modelsOn } from '#lib/server/model-call.ts';
import { identifyCandidates, type Found } from '#lib/server/speakers.ts';
import { runInRequest } from '#lib/server/stage-jobs.ts';
import { suggestTurns } from '#lib/server/turn-names.ts';
import { getVideoMeta, type VideoMeta } from '#lib/server/videometa.ts';
import type { Candidate, Cue, VoiceSegment } from '#lib/shared/types.ts';

const MAX_SPEAKER_CUES = 6000;

interface Out {
  found: Found & { tier: number | null };
  /** 找候選人的花費（美元） */
  cost: number;
  meta: VideoMeta | null;
  warning: string | null;
}

// 找候選人（模型，幾秒鐘），再用講者模型替轉錄的每個說話段（說話者辨識）判斷是誰、哪一種段落，產生建議的換人點和段落種類；使用者再確認或修改。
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
        const meta = videoId ? await getVideoMeta(videoId) : null; // 說明也給講者模型參考
        if (reuse?.candidates?.length) return { found: { candidates: reuse.candidates, moderator: reuse.moderator ?? null, tier: null }, cost: 0, meta, warning: null };
        let found: Out['found'] = { candidates: [], moderator: null, tier: null };
        let warning: string | null = null;
        let cost = 0;
        if (!modelsOn()) warning = (mockMode() ? '模擬模式（MOCK=1）不送語言模型的請求，所以沒有自動找候選人；請自己加入候選人' : '沒有設定 OPENROUTER_API_KEY，所以沒有自動找候選人；請自己加入候選人');
        else {
          try {
            const r = await identifyCandidates({ meta: reuse?.confirmed ? null : meta, cues: b.cues });
            found = r;
            cost = r.cost;
          } catch (e) {
            if (!(e instanceof ModelCallError)) throw e;
            warning = e.message; // 找不到人、模型輸出不能用、連不上 OpenRouter：都不擋住使用者
          }
        }
        return { found, cost, meta, warning };
      };
      const build = async (out: Out, cues: Cue[], voices?: VoiceSegment[], saved?: Partial<SpeakersFile>, signal?: AbortSignal): Promise<SpeakersFile> => {
        const { marks, kinds, cost } = await suggestTurns({ voices, cues, candidates: out.found.candidates, moderator: out.found.moderator, description: out.meta?.description, signal });
        if (signal?.aborted) throw new runs.RunError('已取消', 409); // 使用者按了「取消」：不存這次的建議
        return assignment({
          candidates: out.found.candidates,
          marks,
          kinds,
          cues,
          saved: {
            tier: out.found.tier,
            moderator: out.found.moderator,
            usedMeta: Boolean(out.meta),
            meta: out.meta ? { title: out.meta.title, description: String(out.meta.description || '').slice(0, 10000) } : null,
            ...saved,
            modelCost: (saved?.modelCost ?? 0) + out.cost + cost,
          },
        });
      };
      if (b.runId === undefined) {
        const out = await find();
        return { ...(await build(out, b.cues)), warning: out.warning };
      }
      const got = await runs.getRun(b.runId); // 沒有這筆分析就 404／400
      const cues = got.transcript?.cues ?? b.cues;
      const reuse = { candidates: got.run.candidates, moderator: got.run.moderator, confirmed: Boolean(got.run.source.confirmed) };
      let warning: string | null = null;
      // 網頁關掉不停（結果照樣存）；只有「取消」（POST /api/runs/:id/speakers/cancel）會停
      const result = await runInRequest(b.runId, 'speakers', async (signal) => {
        const out = await find(reuse);
        warning = out.warning;
        const data = await build(out, cues, got.transcript?.cues ? got.transcript.voices : undefined, undefined, signal); // 說話者辨識的時間對應存著的逐字稿
        return { result: data, data, extra: { candidates: data.candidates } };
      });
      await refreshUnitsStage(b.runId);
      return { ...result, runId: b.runId, warning };
    },
    { logAll: true }
  );
