import type { RequestHandler } from './$types';
import { assignment, save } from '#lib/server/assignment.ts';
import { respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { mergeSuggestedMarks, suggestMarks } from '#lib/server/speakers.ts';

// 從影片說明的時間表重新產生建議的換人點：使用者自己標的（沒有 suggested）一律保留，舊的建議換成新的；
// 新建議落在使用者標過的 cue 上就不用
export const POST: RequestHandler = ({ params }) =>
  respond(async () => {
    const got = await runs.getRun(params.id);
    const cues = got.transcript?.cues;
    const saved = got.speakers;
    if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
    const suggestions = suggestMarks({ description: saved.meta?.description, cues, candidates: saved.candidates, moderator: saved.moderator });
    const marks = mergeSuggestedMarks({ saved, suggestions, cues });
    const data = assignment({ candidates: saved.candidates, marks, cues, saved });
    return { run: await save(params.id, got, data, saved.candidates), speakers: data, suggested: marks.filter((m) => m.suggested).length };
  });
