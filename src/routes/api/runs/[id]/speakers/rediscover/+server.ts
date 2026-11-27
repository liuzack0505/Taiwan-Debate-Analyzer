import type { RequestHandler } from './$types';
import { assignment, save } from '#lib/server/assignment.ts';
import { respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { mockMode, ModelCallError, modelsOn } from '#lib/server/model-call.ts';
import { identifyCandidates, mergeCandidates, mergeSuggestedMarks } from '#lib/server/speakers.ts';
import { suggestTurns } from '#lib/server/turn-names.ts';
import { getVideoMeta } from '#lib/server/videometa.ts';

// 重新找候選人和建議的換人點（例如建立這筆之後才設定了 OpenRouter 金鑰）：重讀影片說明、重新找候選人、再問一次講者模型，
// 併進這筆已存的結果，只增不減——使用者加的／改的候選人和自己標的換人點都保留。任何失敗都不動這筆
export const POST: RequestHandler = ({ params }) =>
  respond(async () => {
    const got = await runs.getRun(params.id);
    const cues = got.transcript?.cues;
    const saved = got.speakers;
    if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
    if (got.run.source.kind === 'sample') throw new runs.RunError('範例資料自帶候選人和講者，不能重新找', 403);
    runs.refuseWhileRunning(got.run); // 別的步驟在跑：存不了，先不要送付費的請求（存的時候還會再檢查一次）
    if (!modelsOn()) throw new runs.RunError(mockMode() ? '模擬模式（MOCK=1）不送語言模型的請求，所以不能重新找' : '沒有設定 OPENROUTER_API_KEY：請在 .env 設定後重新啟動伺服器，再按一次', 409);
    const videoId = got.run.source.videoId;
    const fresh = videoId ? await getVideoMeta(videoId) : null; // 抓不到就用原本存的
    const meta = fresh ?? (saved.meta ? { title: saved.meta.title, description: saved.meta.description } : null);
    let found;
    try {
      found = await identifyCandidates({ meta, cues });
    } catch (e) {
      if (e instanceof ModelCallError) throw new runs.RunError(e.message, 502);
      throw e;
    }
    const merged = mergeCandidates(saved.candidates, found.candidates);
    const moderator = saved.moderator ?? found.moderator;
    const { marks: suggestions, kinds, cost } = await suggestTurns({ voices: got.transcript?.voices, cues, candidates: merged.candidates, moderator, description: meta?.description });
    const marks = mergeSuggestedMarks({ saved, suggestions, cues });
    const data = assignment({
      candidates: merged.candidates,
      marks,
      kinds,
      cues,
      saved: {
        ...saved,
        tier: saved.tier ?? found.tier,
        modelCost: (saved.modelCost ?? 0) + found.cost + cost,
        moderator,
        usedMeta: Boolean(meta) || saved.usedMeta,
        meta: meta ? { title: meta.title, description: String(meta.description || '').slice(0, 10000) } : saved.meta,
      },
    });
    return {
      run: await save(params.id, got, data, merged.candidates),
      speakers: data,
      addedCandidates: merged.added,
      skippedCandidates: merged.skipped,
      suggested: marks.filter((m) => m.suggested).length,
    };
  });
