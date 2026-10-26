import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.TYPESAFE_API_KEY = 'test';
const { findEnds, END_QUESTION } = await import('../lib/sentence-ends.js');
const { callJev } = await import('../lib/jev.js');

const cues = ['甲', '乙', '丙', '丁', '戊', '', '己'].map((text, i) => ({ text, start: i, end: i + 1 }));
const fakeCall = (log, probs = () => 0.8) => async (state, questions) => {
  log.push({ state, questions });
  return { answers: { punctuation: { choice: state.sentence === '乙' ? 'comma' : state.sentence === '丁' ? 'question' : state.sentence === '丙' ? 'enumeration' : 'none' }, sentence_end: { choice: 'ends', confidence: 0.8, probabilities: { ends: probs(state), continues: 0.2 } } } };
};

test('findEnds asks once per non-empty cue with 3 before and 2 after', async () => {
  const log = [];
  const progress = [];
  const { ends, marks } = await findEnds(cues, { call: fakeCall(log), concurrency: 1, onProgress: (d, t) => progress.push([d, t]) });
  assert.equal(log.length, 6); // 7 cues, 1 empty
  assert.deepEqual(marks, ['', '，', '、', '？', '', '', '']); // 沒有答案或選「none」就沒有標點；空的 cue 不問
  assert.equal(ends.length, 7);
  assert.equal(ends[5], 0);
  assert.deepEqual(progress.at(-1), [7, 7]);
  const first = log.find((l) => l.state.sentence === '甲').state;
  assert.deepEqual([first.context_before, first.context_after], [[], ['乙', '丙']]);
  const mid = log.find((l) => l.state.sentence === '戊').state;
  assert.deepEqual([mid.context_before, mid.context_after], [['乙', '丙', '丁'], ['', '己']]);
  const last = log.find((l) => l.state.sentence === '己').state;
  assert.deepEqual(last.context_after, []);
  assert.deepEqual(Object.keys(log[0].questions), ['sentence_end', 'punctuation']);
  assert.deepEqual(Object.keys(END_QUESTION.sentence_end.criteria), ['ends', 'continues']);
});

test('findEnds rounds probabilities to 2 decimals and falls back to the choice', async () => {
  const { ends } = await findEnds(cues.slice(0, 2), { call: fakeCall([], () => 0.123456), concurrency: 1 });
  assert.deepEqual(ends, [0.12, 0.12]);
  const noProbs = async () => ({ answers: { sentence_end: { choice: 'continues', confidence: 0.9 } } });
  const r = await findEnds(cues.slice(0, 1), { call: noProbs });
  assert.deepEqual([r.ends, r.marks], [[0.1], ['']]); // 沒有標點答案：不加標點
});

test('findEnds stops early when aborted', async () => {
  const ac = new AbortController();
  let n = 0;
  const call = async () => {
    if (++n === 2) ac.abort();
    return { answers: { sentence_end: { probabilities: { ends: 0.5 } } } };
  };
  await assert.rejects(findEnds(cues, { call, concurrency: 1, signal: ac.signal }), (e) => e.cancelled === true);
  assert.ok(n < 6);
});

test('a 429 from Jev is retried', { timeout: 10000 }, async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => (++calls === 1 ? new Response('slow', { status: 429 }) : new Response(JSON.stringify({ answers: { sentence_end: { probabilities: { ends: 0.7 } } } }), { status: 200 }));
  try {
    const r = await callJev({ sentence: 'x' }, END_QUESTION);
    assert.equal(r.answers.sentence_end.probabilities.ends, 0.7);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = real;
  }
});
