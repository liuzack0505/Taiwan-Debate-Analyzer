// 公開網站的資料包：類別（含手動修正）、連結、只放公開頁面要顯示的欄位
import { expect, test } from 'vitest';
import { buildBundle, type Bundle } from '../src/lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile } from '../src/lib/shared/types.ts';

const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: null, name: '乙' }];
const s = (id: string, idx: number, speaker: string, start: number, text: string): Sentence => ({ id, idx, speaker, start, end: start + 4, text, cue: idx });
const sentences = [s('s0', 0, 'mod', 0, '歡迎收看'), s('s1', 1, 'c1', 10, '我要蓋捷運'), s('s2', 2, 'c2', 20, '你說謊'), s('s3', 3, 'c1', 30, '那不是事實')];
const lab = (id: string, fn: string, extra: Partial<Label> = {}): [string, Label] => [id, { id, function: fn, functionConfidence: 0.93, functionProbs: { acclaim: 0.9 }, topic: 'policy', topicConfidence: 0.88, target: 'none', targetConfidence: 0.7, defenseType: 'not_defense', defenseConfidence: 0.6, ...extra }];
const labels = [lab('s1', 'acclaim'), lab('s2', 'attack', { target: 'c1' }), lab('s3', 'defense', { defenseType: 'denial' })];
const summary: SummaryFile = {
  model: 'secret/model',
  at: '2026-10-31T00:00:00Z',
  candidates: [
    { id: 'c1', inputIds: ['s1'], directions: [{ title: '交通', ideas: [{ text: '興建捷運', sentenceIds: ['s1'] }] }] },
    { id: 'c2', inputIds: [], directions: [], error: '沒做成' },
  ],
};
const base = { id: 'abc', title: '政見會', videoId: 'Uu0abOLw5bs', candidates, sentences, labels };

test('title, video, candidates, sentences with times and speakers, and the duration', () => {
  const b = buildBundle(base);
  expect(b).toMatchObject({ version: 2, id: 'abc', title: '政見會', videoId: 'Uu0abOLw5bs', duration: 34 });
  expect(b.candidates).toEqual([{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: null, name: '乙' }]);
  expect(b.sentences.map((x) => [x.id, x.speaker, x.start, x.end])).toEqual([['s0', 'mod', 0, 4], ['s1', 'c1', 10, 14], ['s2', 'c2', 20, 24], ['s3', 'c1', 30, 34]]);
});

test('labels keep the plain fields; the bundle has no defense links', () => {
  const b = buildBundle(base);
  expect(b.labels.s1).toEqual({ function: 'acclaim', topic: 'policy', target: 'none', defenseType: 'not_defense' });
  expect(b.labels.s2).toMatchObject({ function: 'attack', target: 'c1' });
  expect(b.labels.s3).toMatchObject({ function: 'defense', defenseType: 'denial' });
  expect('links' in b).toBe(false);
  expect(b.labels.s0).toBeUndefined(); // 主持人的句子沒有分類
});

test('a manual correction becomes the category of the bundle', () => {
  const b = buildBundle({ ...base, overrides: [['s2', 'other']] });
  expect(b.labels.s2.function).toBe('other');
  expect(b.labels.s1.function).toBe('acclaim');
});

test('corrected details become the topic, target and defense method of the bundle', () => {
  const b = buildBundle({ ...base, edits: { s2: { target: 'c2', topic: 'character' }, s3: { defenseType: 'apology' } } });
  expect(b.labels.s2).toMatchObject({ function: 'attack', target: 'c2', topic: 'character' });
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
  expect(Object.keys(b).sort()).toEqual(['candidates', 'duration', 'id', 'labels', 'sentences', 'summary', 'title', 'version', 'videoId']);
  expect(Object.keys(b.labels.s1).sort()).toEqual(['defenseType', 'function', 'target', 'topic']);
  expect(Object.keys(b.sentences[1]).sort()).toEqual(['end', 'id', 'speaker', 'start', 'text']);
  const text = JSON.stringify(b);
  for (const secret of ['secret/model', 'functionProbs', 'Confidence', '2026-10-31T00:00:00Z', 'inputIds']) expect(text).not.toContain(secret);
  const _check: Bundle = b;
  expect(_check.version).toBe(2);
});

test('version 2 with exchanges: speech acts, parents and follow-ups on the units, the sections and the judgments, all with corrections applied', () => {
  const withActs = [lab('s1', 'acclaim', { speechAct: 'assertion' }), lab('s2', 'attack', { target: 'c1', speechAct: 'question' }), lab('s3', 'defense', { defenseType: 'denial', speechAct: 'assertion' })];
  const sections = [{ from: 0, to: 1, kind: 'statement' as const }, { from: 2, to: 3, kind: 'cross' as const }];
  const b = buildBundle({
    ...base,
    labels: withActs,
    replies: [['s1', null], ['s2', 's1'], ['s3', 's2']],
    judgments: [['s2:c1', { answered: 'none', nonReply: 'ignore_question' }]],
    followUps: [['s3', { kind: 'moves_on' }]],
    sections,
    edits: { s3: { followUp: 'challenges', speechAct: 'question' }, 's2:c1': { nonReply: 'attack_questioner' }, s2: { repliesTo: 'none' } },
  });
  expect(b.version).toBe(2);
  expect(b.labels.s1).toEqual({ function: 'acclaim', topic: 'policy', target: 'none', defenseType: 'not_defense', speechAct: 'assertion' });
  expect(b.labels.s2.repliesTo).toBeUndefined(); // 使用者改成不回應
  expect(b.labels.s3).toMatchObject({ repliesTo: 's2', followUp: 'challenges', speechAct: 'question' });
  expect(b.sections).toEqual(sections);
  expect(b.judgments).toEqual({ 's2:c1': { answered: 'none', nonReply: 'attack_questioner' } });
  const text = JSON.stringify(b);
  expect(text).not.toMatch(/confidence|hasEvidence|isPromise/);
});

test('an analysis of an older version gives no parents, sections or judgments', () => {
  const b = buildBundle(base);
  expect('sections' in b).toBe(false);
  expect('judgments' in b).toBe(false);
  expect(Object.values(b.labels).every((l) => !('repliesTo' in l))).toBe(true);
});


test('with exchanges the bundle names the moderator and media units that are questions, and only those', () => {
  const b = buildBundle({ ...base, replies: [['s1', 's0']], hostActs: [['s0', { act: 'question' }], ['s9', { act: 'question' }]] });
  expect(b.hostQuestions).toEqual(['s0']); // s9 不在單位裡
  const none = buildBundle({ ...base, replies: [['s1', null]], hostActs: [['s0', { act: 'procedural' }]] });
  expect(none.hostQuestions).toEqual([]);
  expect('hostQuestions' in buildBundle({ ...base, hostActs: [['s0', { act: 'question' }]] })).toBe(false); // 沒有回應連結
  expect(JSON.stringify(b)).not.toMatch(/confidence|procedural/);
});

test('the sections of the bundle are positions in its units, not cue numbers', () => {
  // 單位的 cue：0、5、9、14；段落用 cue 編號
  const units = sentences.map((u, i) => ({ ...u, cue: [0, 5, 9, 14][i] }));
  const b = buildBundle({ ...base, sentences: units, replies: [['s1', null]], sections: [{ from: 0, to: 8, kind: 'statement' }, { from: 9, to: 20, kind: 'cross' }, { from: 21, to: 30, kind: 'question' }] });
  expect(b.sections).toEqual([{ from: 0, to: 1, kind: 'statement' }, { from: 2, to: 3, kind: 'cross' }]);
});

test('the bundle holds the discussion points with the corrections applied, and only those with two units or more', () => {
  const points = [{ id: 'p1', title: '捷運', units: ['s1', 's2'] }, { id: 'p2', title: '誰說謊', units: ['s2', 's3'] }, { id: 'p3', title: '會變小的', units: ['s1', 's3'] }];
  const plain = buildBundle({ ...base, points });
  expect(plain.points).toEqual(points); // 一個單位可以在好幾個討論點
  const b = buildBundle({ ...base, points, edits: { s3: { points: ['p1', 'p2'] }, p2: { title: '說謊的指控' } } });
  expect(b.points).toEqual([{ id: 'p1', title: '捷運', units: ['s1', 's2', 's3'] }, { id: 'p2', title: '說謊的指控', units: ['s2', 's3'] }]);
  expect('points' in buildBundle(base)).toBe(false); // 沒有整理過討論點
  expect(buildBundle({ ...base, points: [] }).points).toEqual([]);
});
