import type { RequestHandler } from './$types';
import { assignment, save } from '#lib/server/assignment.ts';
import { respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { mergeSuggestedMarks } from '#lib/server/speakers.ts';
import { trackRequest } from '#lib/server/stage-jobs.ts';
import { suggestTurns } from '#lib/server/turn-names.ts';

// 用講者模型重新產生建議的換人點和段落種類：使用者自己標的（沒有 suggested）一律保留，舊的建議換成新的；
// 新建議落在使用者標過的 cue 上就不用；已經有種類的輪次不改
export const POST: RequestHandler = ({ params }) =>
  respond(async () => {
    const got = await runs.getRun(params.id);
    const cues = got.transcript?.cues;
    const saved = got.speakers;
    if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
    if (got.run.source.kind === 'sample') throw new runs.RunError('範例資料自帶候選人和講者，不能重新建議', 403);
    runs.refuseWhileRunning(got.run); // 別的步驟在跑：存不了，先不要送付費的請求（存的時候還會再檢查一次）
    // 網頁關掉不停；按「取消」才停，停了什麼都不存
    const { signal, end } = trackRequest(params.id);
    let out;
    try {
      out = await suggestTurns({ voices: got.transcript?.voices, cues, candidates: saved.candidates, moderator: saved.moderator, description: saved.meta?.description, signal });
    } finally {
      end();
    }
    if (signal.aborted) throw new runs.RunError('已取消', 409);
    const { marks: suggestions, kinds } = out;
    const marks = mergeSuggestedMarks({ saved, suggestions });
    const data = assignment({ candidates: saved.candidates, marks, kinds, cues, saved: { ...saved, modelCost: (saved.modelCost ?? 0) + out.cost } });
    return { run: await save(params.id, got, data, saved.candidates), speakers: data, suggested: marks.filter((m) => m.suggested).length };
  });
