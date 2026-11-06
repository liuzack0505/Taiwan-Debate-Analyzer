import type { RequestHandler } from './$types';
import { assignment, save } from '#lib/server/assignment.ts';
import { respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { mergeSuggestedMarks } from '#lib/server/speakers.ts';
import { endSpeakerJob, startSpeakerJob } from '#lib/server/speaker-jobs.ts';
import { suggestTurns } from '#lib/server/turn-names.ts';

// 用講者模型重新產生建議的換人點和段落種類：使用者自己標的（沒有 suggested）一律保留，舊的建議換成新的；
// 新建議落在使用者標過的 cue 上就不用；已經有種類的輪次不改
export const POST: RequestHandler = ({ params }) =>
  respond(async () => {
    const got = await runs.getRun(params.id);
    const cues = got.transcript?.cues;
    const saved = got.speakers;
    if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
    // 網頁關掉不停；按「取消」才停，停了什麼都不存
    const ac = startSpeakerJob(params.id);
    let out;
    try {
      out = await suggestTurns({ voices: got.transcript?.voices, cues, candidates: saved.candidates, moderator: saved.moderator, description: saved.meta?.description, signal: ac.signal });
    } finally {
      endSpeakerJob(params.id, ac);
    }
    if (ac.signal.aborted) throw new runs.RunError('已取消', 409);
    const { marks: suggestions, kinds } = out;
    const marks = mergeSuggestedMarks({ saved, suggestions, cues });
    const data = assignment({ candidates: saved.candidates, marks, kinds, cues, saved });
    return { run: await save(params.id, got, data, saved.candidates), speakers: data, suggested: marks.filter((m) => m.suggested).length };
  });
