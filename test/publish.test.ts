// 公開網站的資料包：類別（含手動修正）、連結、只放公開頁面要顯示的欄位
import { expect, test } from 'vitest';
import { buildBundle, type Bundle } from '../src/lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile } from '../src/lib/shared/types.ts';

const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: null, name: '乙' }];
const s = (id: string, idx: number, speaker: string, start: number, text: string): Sentence => ({ id, idx, speaker, start, end: start + 4, text, cue: idx });
const sentences = [s('s0', 0, 'mod', 0, '歡迎收看'), s('s1', 1, 'c1', 10, '我要蓋捷運'), s('s2', 2, 'c2', 20, '你說謊'), s('s3', 3, 'c1', 30, '那不是事實')];
const lab = (id: string, fn: string, extra: Partial<Label> = {}): [string, Label] => [id, { id, function: fn, functionConfidence: 0.93, functionProbs: { acclaim: 0.9 }, topic: 'policy', topicConfidence: 0.88, target: 'none', targetConfidence: 0.7, defenseType: 'not_defense', defenseConfidence: 0.6, hasEvidence: 0.8, isPromise: 0.7, ...extra }];
const labels = [lab('s1', 'acclaim'), lab('s2', 'attack', { target: 'c1', hasEvidence: 0.2, isPromise: 0.1 }), lab('s3', 'defense', { defenseType: 'denial' })];
const summary: SummaryFile = {
  model: 'secret/model',
  at: '2026-10-31T00:00:00Z',
  candidates: [
    { id: 'c1', inputIds: ['s1'], directions: [{ title: '交通', ideas: [{ text: '興建捷運', sentenceIds: ['s1'] }] }] },
    { id: 'c2', inputIds: [], directions: [], error: '沒做成' },
  ],
};
const base = { id: 'abc', title: '政見會', videoId: 'Uu0abOLw5bs', candidates, sentences, labels, links: [['s3', 's2']] as [string, string][] };

test('title, video, candidates, sentences with times and speakers, and the duration', () => {
  const b = buildBundle(base);
  expect(b).toMatchObject({ version: 1, id: 'abc', title: '政見會', videoId: 'Uu0abOLw5bs', duration: 34 });
  expect(b.candidates).toEqual([{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: null, name: '乙' }]);
  expect(b.sentences.map((x) => [x.id, x.speaker, x.start, x.end])).toEqual([['s0', 'mod', 0, 4], ['s1', 'c1', 10, 14], ['s2', 'c2', 20, 24], ['s3', 'c1', 30, 34]]);
});

test('labels keep the plain fields; evidence and promise become flags; links point from a reply to its attack', () => {
  const b = buildBundle(base);
  expect(b.labels.s1).toEqual({ function: 'acclaim', topic: 'policy', target: 'none', defenseType: 'not_defense', hasEvidence: true, isPromise: true });
  expect(b.labels.s2).toMatchObject({ function: 'attack', target: 'c1', hasEvidence: false, isPromise: false });
  expect(b.labels.s3).toMatchObject({ function: 'defense', defenseType: 'denial' });
  expect(b.links).toEqual({ s3: 's2' });
  expect(b.labels.s0).toBeUndefined(); // 主持人的句子沒有分類
});

test('a manual correction becomes the category of the bundle', () => {
  const b = buildBundle({ ...base, overrides: [['s2', 'other']] });
  expect(b.labels.s2.function).toBe('other');
  expect(b.labels.s1.function).toBe('acclaim');
});

test('corrected details become the topic, target, defense method and evidence of the bundle', () => {
  const b = buildBundle({ ...base, edits: { s2: { target: 'c2', topic: 'character', hasEvidence: true }, s3: { defenseType: 'apology' } } });
  expect(b.labels.s2).toMatchObject({ function: 'attack', target: 'c2', topic: 'character', hasEvidence: true });
  expect(b.labels.s3).toMatchObject({ defenseType: 'apology' });
  expect(b.labels.s1.target).toBe('none'); // 沒改的句子不變
});

test('the summary keeps directions and ideas only; a candidate that failed is left out; no summary gives null', () => {
  const b = buildBundle({ ...base, summary });
  expect(b.summary).toEqual({ candidates: [{ id: 'c1', directions: [{ title: '交通', ideas: [{ text: '興建捷運', sentenceIds: ['s1'] }] }] }] });
  expect(buildBundle(base).summary).toBeNull();
  expect(buildBundle({ ...base, summary: { ...summary, candidates: [summary.candidates[1]] } }).summary).toBeNull();
});

test('nothing private or model-related is in the bundle: the exact list of keys', () => {
  const b = buildBundle({ ...base, summary });
  expect(Object.keys(b).sort()).toEqual(['candidates', 'duration', 'id', 'labels', 'links', 'sentences', 'summary', 'title', 'version', 'videoId']);
  expect(Object.keys(b.labels.s1).sort()).toEqual(['defenseType', 'function', 'hasEvidence', 'isPromise', 'target', 'topic']);
  expect(Object.keys(b.sentences[1]).sort()).toEqual(['end', 'id', 'speaker', 'start', 'text']);
  const text = JSON.stringify(b);
  for (const secret of ['secret/model', 'functionProbs', 'Confidence', '2026-10-31T00:00:00Z', 'inputIds']) expect(text).not.toContain(secret);
  const _check: Bundle = b;
  expect(_check.version).toBe(1);
});

test('display text is kept only when it differs from the text', () => {
  const b = buildBundle({ ...base, sentences: [{ ...sentences[1], display: '我要蓋捷運。' }, { ...sentences[2], display: sentences[2].text }] });
  expect(b.sentences[0].display).toBe('我要蓋捷運。');
  expect('display' in b.sentences[1]).toBe(false);
});
