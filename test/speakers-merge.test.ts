import assert from 'node:assert/strict';
import { test } from 'vitest';
import { mergeCandidates, mergeSuggestedMarks } from '../src/lib/server/speakers.ts';

const found = (...names: string[]) => names.map((name, i) => ({ name, number: i + 1 }));

test('mergeCandidates: an empty run gets everything found, with the found numbers', () => {
  const r = mergeCandidates([], found('侯友宜', '賴清德', '柯文哲'));
  assert.deepEqual(r.candidates.map((c) => [c.id, c.name, c.number]), [['c1', '侯友宜', 1], ['c2', '賴清德', 2], ['c3', '柯文哲', 3]]);
  assert.deepEqual([r.added, r.skipped], [3, 0]);
});

test('mergeCandidates: existing candidates are kept unchanged and a found name that matches is not added again', () => {
  const existing = [{ id: 'c1', name: '侯友宜', number: null }, { id: 'c7', name: '手動加的', number: 9 }];
  const r = mergeCandidates(existing, found(' 侯友宜 ', '賴清德'));
  assert.deepEqual(r.candidates, [...existing, { id: 'c2', name: '賴清德', number: 2 }]);
  assert.equal(r.added, 1);
  assert.deepEqual(existing[0], { id: 'c1', name: '侯友宜', number: null }, 'the input is not modified');
});

test('mergeCandidates: new ids are the first unused c<k>, and a number someone else already has is dropped', () => {
  const existing = [{ id: 'c1', name: '甲甲', number: 2 }, { id: 'c3', name: '乙乙', number: null }];
  const r = mergeCandidates(existing, [{ name: '丙丙', number: 2 }, { name: '丁丁', number: 5 }]);
  assert.deepEqual(r.candidates.slice(2), [{ id: 'c2', name: '丙丙', number: null }, { id: 'c4', name: '丁丁', number: 5 }]);
});

test('mergeCandidates: the limit counts what did not fit as skipped, and nothing new is a no-op', () => {
  const existing = Array.from({ length: 11 }, (_, i) => ({ id: `c${i + 1}`, name: `候選人${i}`, number: null }));
  const r = mergeCandidates(existing, found('新一位', '新二位', '新三位'));
  assert.equal(r.candidates.length, 12);
  assert.deepEqual([r.added, r.skipped], [1, 2]);
  const same = mergeCandidates(existing, found('候選人0', '候選人3'));
  assert.deepEqual([same.added, same.skipped, same.candidates.length], [0, 0, 11]);
});

test('mergeSuggestedMarks: keeps the user marks, replaces old suggestions, drops one on a user-marked cue and a redundant one', () => {
  const saved = { marks: [{ cue: 2, speaker: 'c1' }, { cue: 5, speaker: 'c2', suggested: true }, { cue: 9, speaker: 'mod' }] };
  const suggestions = [
    { cue: 2, speaker: 'c2', suggested: true }, // 使用者標過的 cue
    { cue: 4, speaker: 'c1', suggested: true }, // 前一個標記已經是 c1
    { cue: 7, speaker: 'c3', suggested: true },
  ];
  assert.deepEqual(mergeSuggestedMarks({ saved, suggestions, cues: new Array(12) }), [
    { cue: 2, speaker: 'c1' },
    { cue: 7, speaker: 'c3', suggested: true },
    { cue: 9, speaker: 'mod' },
  ]);
});

test('mergeSuggestedMarks: a run saved without marks is converted from its speakers first', () => {
  const saved = { speakers: ['mod', 'mod', 'c1', 'c1'], segments: [] };
  assert.deepEqual(mergeSuggestedMarks({ saved, suggestions: [], cues: new Array(4) }), [{ cue: 2, speaker: 'c1' }]);
});
