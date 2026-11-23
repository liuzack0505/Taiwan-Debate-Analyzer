// 下載的內容：JSON 帶著政見摘要，CSV 不變
import { expect, test } from 'vitest';
import { AppState } from '../../src/lib/client/app.svelte.ts';
import { exportPayload, exportRows } from '../../src/lib/client/export.ts';
import type { Label, Sentence, SummaryFile } from '../../src/lib/shared/types.ts';

const label = (id: string): Label => ({ id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9 });
function appWith(summary: SummaryFile | null) {
  const app = new AppState();
  app.candidates = [{ id: 'c1', number: 1, name: '甲' }];
  const s: Sentence = { id: 's0', idx: 0, speaker: 'c1', start: 1, end: 2, text: '先蓋捷運', cue: 0 };
  app.sentences = [s];
  app.labels.set('s0', label('s0'));
  app.summary = summary;
  return app;
}

test('the JSON export contains the saved summary when there is one, and no summary key when there is not', () => {
  const summary: SummaryFile = { model: 'm', at: 't', candidates: [{ id: 'c1', inputIds: ['s0'], directions: [{ title: '交通', ideas: [{ text: '興建捷運', sentenceIds: ['s0'] }] }] }] };
  const withSummary = JSON.parse(JSON.stringify(exportPayload(appWith(summary))));
  expect(withSummary.summary).toEqual(summary);
  expect(withSummary.sentences).toHaveLength(1);
  expect('summary' in exportPayload(appWith(null))).toBe(false);
});

test('the CSV rows are the same with or without a summary', () => {
  const summary: SummaryFile = { model: 'm', at: 't', candidates: [{ id: 'c1', inputIds: ['s0'], directions: [] }] };
  expect(exportRows(appWith(summary))).toEqual(exportRows(appWith(null)));
  expect(Object.keys(exportRows(appWith(summary))[0])).not.toContain('summary');
});

test('the rows carry whether the unit asks, what it points at, the reaction kind and the answers of a question (corrections applied); the JSON lists the judgments', () => {
  const app = new AppState();
  app.candidates = [{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: 2, name: '乙' }];
  const s = (id: string, idx: number, speaker: string, text: string): Sentence => ({ id, idx, speaker, start: idx, end: idx + 1, text, cue: idx });
  app.sentences = [s('s0', 0, 'c1', '你知道原因嗎？'), s('s1', 1, 'c2', '我來談政績。'), s('s2', 2, 'c1', '你沒回答。'), s('s3', 3, 'c2', '謝謝。'), s('s4', 4, 'c1', '先說背景。'), s('s5', 5, 'c1', '你的政策失敗。'), s('s6', 6, 'c2', '沒有失敗，原因我也知道。')];
  for (const u of app.sentences) app.labels.set(u.id, label(u.id));
  const to = (...ids: string[]) => ({ replies: ids.map((unit) => ({ unit, spans: [] })) });
  app.links.set('s0', { asks: true });
  app.links.set('s1', to('s0'));
  app.links.set('s2', to('s1'));
  app.links.set('s3', {});
  app.links.set('s4', { setup: 's5' });
  app.links.set('s5', {});
  app.links.set('s6', to('s5', 's0'));
  app.reactions.set('s2', { kind: 'challenges' });
  app.judgments.set('s0:c2', { answered: 'none', nonReply: 'ignore_question' });
  app.edits.set('s0:c2', { nonReply: 'political_point' });
  const rows = exportRows(app);
  expect(rows.map((r) => [r.asks, r.points_at, r.reaction, r.answers])).toEqual([
    ['true', '', '', '2號 乙=none/political_point'],
    ['', 's0', '', ''],
    ['', 's1', 'challenges', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''], // 沒有要回答、但有人回應
    ['', 's5 s0', '', ''], // 對著兩個單位說
  ]);
  expect(exportPayload(app).judgments).toEqual([{ question: 's0', candidate: 'c2', answered: 'none', non_reply: 'political_point' }]);
  for (const gone of ['exchange_role', 'has_evidence', 'speech_act', 'replies_to', 'reply_kind', 'follow_up']) expect(rows[0]).not.toHaveProperty(gone);
});

test('the rows give the title of the point of each unit; the JSON lists the points', () => {
  const app = new AppState();
  app.candidates = [{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: 2, name: '乙' }];
  const s = (id: string, idx: number, speaker: string, text: string): Sentence => ({ id, idx, speaker, start: idx, end: idx + 1, text, cue: idx });
  app.sentences = [s('s0', 0, 'c1', '午餐要改善'), s('s1', 1, 'c2', '午餐有做，機場不能遷'), s('s2', 2, 'c1', '機場要遷'), s('s3', 3, 'c2', '謝謝')];
  for (const id of ['s0', 's1', 's2', 's3']) app.labels.set(id, label(id));
  expect(exportRows(app).map((r) => r.points)).toEqual(['', '', '', '']);
  expect('points' in exportPayload(app)).toBe(false);
  app.points = [{ id: 'p1', title: '營養午餐', units: ['s0', 's1'] }, { id: 'p2', title: '松山機場', units: ['s2'] }];
  expect(exportRows(app).map((r) => r.points)).toEqual(['營養午餐', '營養午餐', '松山機場', '']);
  expect(JSON.parse(JSON.stringify(exportPayload(app))).points).toEqual(app.points);
});
