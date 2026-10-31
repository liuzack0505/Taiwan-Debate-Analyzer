// 下載的內容：JSON 帶著政見摘要，CSV 不變
import { expect, test } from 'vitest';
import { AppState } from '../../src/lib/client/app.svelte.ts';
import { exportPayload, exportRows } from '../../src/lib/client/export.ts';
import type { Label, Sentence, SummaryFile } from '../../src/lib/shared/types.ts';

const label = (id: string): Label => ({ id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, hasEvidence: 0, isPromise: 0 });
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
