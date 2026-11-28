import type { RequestHandler } from './$types';
import { assignment, cleanCandidates, save } from '#lib/server/assignment.ts';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';
import { marksFromSpeakers } from '#lib/shared/segment.ts';
import type { SpeakersFile } from '#lib/shared/saved-run.ts';

// 講者標記（使用者標記換人點）：存下候選人和 marks，由伺服器算出每個 cue 的講者與段落；存了就等於重做這一步，之後的分析結果會作廢
// （網頁在改動已完成的分析前會先請使用者確認）。範例資料自帶候選人和講者（body 是 { speakers, candidates }），只有來源是 sample 的分析可以這樣做
export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const got = await runs.getRun(params.id);
    const b = (await readBody(request)) || {};
    const cues = got.transcript?.cues;
    if (!cues?.length) throw badBody('請先存好逐字稿');
    if (Array.isArray(b.marks)) {
      const candidates = cleanCandidates(b.candidates);
      const data = assignment({ candidates, marks: b.marks, cues, saved: got.speakers ?? undefined, sections: b.sections });
      return { run: await save(params.id, got, data, candidates), speakers: data };
    }
    if (got.run.source.kind !== 'sample') throw new runs.RunError('只有範例資料可以直接寫入講者結果', 403);
    const n = cues.length;
    if (!Array.isArray(b.speakers) || b.speakers.length !== n || !b.speakers.every((x: unknown) => typeof x === 'string')) throw badBody('speakers 的筆數要和逐字稿一樣');
    if (!Array.isArray(b.candidates) || b.candidates.length > 12 || !b.candidates.every((c: { id?: unknown; name?: unknown }) => typeof c?.id === 'string' && typeof c?.name === 'string')) throw badBody('candidates 格式不對');
    const candidates = b.candidates.map((c: { id: string; name: string; number?: number | null }) => ({ id: c.id, number: c.number ?? null, name: c.name.slice(0, 40) }));
    // 範例資料自帶每個 cue 的講者：換成換人點，和使用者標的分析存成同一個形狀（範例沒有略過的內容）
    const { manual: _manual, ...made } = assignment({ candidates, marks: marksFromSpeakers(b.speakers), cues });
    const data: SpeakersFile = { ...made, model: 'sample' };
    return { run: await runs.completeStage(params.id, 'speakers', data, { candidates }) };
  });
