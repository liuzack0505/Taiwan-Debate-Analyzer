import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-summary-')), 'data');
process.env.OPENROUTER_API_KEY = 'test';

const runs = await import('../src/lib/server/runs.ts');
const { buildItems } = await import('../src/lib/server/analysis.ts');
const { startAnalysis } = await import('../src/lib/server/analysis.ts');
const { startSummary, cancelSummary, isSummarizing, deps } = await import('../src/lib/server/summary-job.ts');
type Cue = import('../src/lib/shared/types.ts').Cue;
type Candidate = import('../src/lib/shared/types.ts').Candidate;
type Label = import('../src/lib/shared/types.ts').Label;

const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as { cues: Cue[]; candidates: { name: string; number?: number | null }[] };
const truth: string[] = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url), 'utf8'));
const candidates = sample.candidates.map((c, i): Candidate => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
const transcript = { cues: sample.cues };
const speakers = { candidates, speakers: truth, corrections: [], segments: [] };
const file = (id: string, name: string) => path.join(runs.runsDir(), id, name);
const built = buildItems({ transcript, speakers });
const groups = built.sents.map((s) => s.cue); // 一句一個單位（和沒有模型時切分單位的結果一樣）

const label = (id: string, fn: string, topic: string): Label => ({
  id, function: fn, functionConfidence: 0.9, functionProbs: {}, topic, topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9,
});
// c1 的句子全是政見＋自我宣揚，c2 的是政見＋攻擊（不送），c3 的是政見＋自我宣揚
const labelsFor = (): [string, Label][] => built.items.map((it) => [it.id, label(it.id, it.speakerId === 'c2' ? 'attack' : 'acclaim', 'policy')]);

// 一筆分析已完成、可以做摘要的分析（分析結果自己組，不需要 Jev）
async function readyRun({ complete = true, overrides = [] as [string, string][], edits = {} as Record<string, unknown> } = {}) {
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  await runs.completeStage(id, 'analysis', { candidates, labels: labelsFor(), overrides, edits, meta: { mode: 'jev', tokens: 1 }, complete, fingerprint: built.fingerprint, units: 4, groups });
  return id;
}
const waitFor = async (id: string, pred: (g: Awaited<ReturnType<typeof runs.getRun>>) => unknown, what: string) => {
  for (let i = 0; i < 300; i++) {
    const g = await runs.getRun(id);
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`等不到：${what}`);
};
const status = (s: string) => (g: Awaited<ReturnType<typeof runs.getRun>>) => g.run.stages.summary.status === s;

// 假的模型：引用請求裡的第一個句子編號；對名字符合 failFor 的候選人回壞掉的輸出
const calls: string[] = [];
const fakeChat = (failFor: string[] = [], hold?: () => Promise<void>) => async (messages: { content: string }[], opts: { signal?: AbortSignal }) => {
  const user = messages[1].content;
  const who = /候選人：(.+)/.exec(user)![1];
  calls.push(who);
  if (hold) await hold();
  if (opts.signal?.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' });
  if (failFor.some((n) => who.includes(n))) return 'sorry, no json';
  const first = /^(s\d+)\|/m.exec(user)![1];
  return JSON.stringify({ directions: [{ title: `${who}的方向`, ideas: [{ text: '一項主張', sentenceIds: [first] }] }] });
};
const useChat = (fn: typeof deps.chatFn) => (deps.chatFn = fn);
// 一道門：關著的時候，每個請求都停在 hold() 等；open() 之後全部放行
function gate(passFirst = 0) {
  let isOpen = false;
  let n = 0;
  let waiting = 0;
  const resolvers: (() => void)[] = [];
  return {
    hold: () => (isOpen || n++ < passFirst ? Promise.resolve() : (waiting++, new Promise<void>((r) => resolvers.push(r)))),
    open: () => ((isOpen = true), resolvers.splice(0).forEach((r) => r())),
    waiting: () => waiting,
  };
}

test('a summary is made for each candidate with policy sentences, saved per candidate, and the analysis file is not touched', async () => {
  const id = await readyRun();
  const before = readFileSync(file(id, 'analysis.json'), 'utf8');
  calls.length = 0;
  useChat(fakeChat());
  const run = await startSummary(id);
  assert.equal(run.stages.summary.status, 'running');
  const g = await waitFor(id, status('done'), 'summary done');
  assert.equal(g.summary.candidates.length, 3);
  assert.deepEqual(g.summary.candidates.map((c: { id: string }) => c.id), ['c1', 'c2', 'c3']);
  const c1 = g.summary.candidates[0];
  assert.equal(c1.directions[0].ideas[0].sentenceIds.length, 1);
  assert.ok(c1.inputIds.length > 1);
  // c2 的政見句子全是攻擊：沒有送出的句子，也沒有請求
  assert.deepEqual(g.summary.candidates[1], { id: 'c2', inputIds: [], directions: [] });
  assert.equal(calls.length, 2);
  assert.equal(readFileSync(file(id, 'analysis.json'), 'utf8'), before); // 分析一個位元組都沒動
  assert.equal(g.run.stages.analysis.status, 'done');
  assert.equal(g.run.stages.summary.progress, undefined);
  assert.equal(isSummarizing(id), false);
});

test('a failing candidate is saved with its error and does not stop the next one; the step is failed and the others are kept', async () => {
  const id = await readyRun();
  calls.length = 0;
  useChat(fakeChat([candidates[0].name]));
  await startSummary(id);
  const g = await waitFor(id, status('failed'), 'summary failed');
  assert.match(g.run.stages.summary.error!, /1 位候選人沒有做成/);
  const [c1, c2, c3] = g.summary.candidates;
  assert.match(c1.error, /輸出無法使用/);
  assert.deepEqual(c2.directions, []);
  assert.equal(c3.directions.length, 1);
  assert.equal(g.run.stages.analysis.status, 'done'); // 摘要失敗，分析完全不受影響
  assert.equal(calls.filter((w) => w.includes(candidates[0].name)).length, 3); // 重問 2 次
});

test('continue summarizes only the candidates without a result and keeps the finished ones', async () => {
  const id = await readyRun();
  useChat(fakeChat([candidates[0].name]));
  await startSummary(id);
  await waitFor(id, status('failed'), 'first run failed');
  const c3Before = (await runs.getRun(id)).summary.candidates[2];
  calls.length = 0;
  useChat(fakeChat());
  await startSummary(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'continue done');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes(candidates[0].name));
  assert.equal(g.summary.candidates[0].error, undefined);
  assert.equal(g.summary.candidates[0].directions.length, 1);
  assert.deepEqual(g.summary.candidates[2], c3Before);
  // restart makes everyone again
  calls.length = 0;
  await startSummary(id, { mode: 'restart' });
  await waitFor(id, status('done'), 'restart done');
  assert.equal(calls.length, 2);
});

test('candidates are summarized at the same time: both requests are sent before either answers', async () => {
  const id = await readyRun();
  calls.length = 0;
  const g1 = gate();
  useChat(fakeChat([], g1.hold));
  await startSummary(id);
  await waitFor(id, () => g1.waiting() === 2, 'both requests waiting'); // c1 和 c3 有政見句子，c2 沒有
  assert.equal(calls.length, 2);
  g1.open();
  const g = await waitFor(id, status('done'), 'done');
  assert.deepEqual(g.summary.candidates.map((c: { id: string }) => c.id), ['c1', 'c2', 'c3']); // 不管誰先做完，存的順序還是候選人的順序
});

test('cancel stops further requests and keeps the candidates already saved', async () => {
  const id = await readyRun();
  calls.length = 0;
  const g1 = gate(1); // 第一位的請求放行，第二位的請求停住
  useChat(fakeChat([], g1.hold));
  await startSummary(id);
  await waitFor(id, () => g1.waiting() === 1, 'second request is waiting');
  cancelSummary(id);
  g1.open();
  const g = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(g.run.stages.summary.error, '已取消');
  assert.deepEqual(g.summary.candidates.map((c: { id: string }) => c.id), ['c1', 'c2']); // 第三位候選人的結果沒有存
  assert.equal(calls.length, 2); // 第三個請求已經送出去了，之後沒有再送
  assert.throws(() => cancelSummary(id), /沒有正在進行/);
});

test('redoing an earlier step while the summary runs makes the job write nothing', async () => {
  const id = await readyRun();
  const g1 = gate();
  useChat(fakeChat([], g1.hold));
  await startSummary(id);
  await waitFor(id, () => g1.waiting() >= 1, 'first request sent');
  await runs.completeStage(id, 'speakers', speakers, { candidates }); // 前面的步驟重新做完：分析和摘要都被重設
  g1.open();
  await new Promise((r) => setTimeout(r, 200));
  const g = await runs.getRun(id);
  assert.equal(g.run.stages.summary.status, 'pending');
  assert.ok(!existsSync(file(id, 'summary.json')));
  assert.equal(g.summary, null);
});

test('requests are refused when the analysis is not complete, while a summary runs, and for a bad mode; the analysis cannot restart during a summary', async () => {
  const none = (await runs.createRun({ source: { kind: 'sample' } })).id;
  await assert.rejects(startSummary(none), (e: { status?: number }) => e.status === 409);
  const partial = await readyRun({ complete: false });
  await assert.rejects(startSummary(partial), (e: { status?: number }) => e.status === 409);
  const id = await readyRun();
  await assert.rejects(startSummary(id, { mode: 'nope' }), (e: { status?: number }) => e.status === 400);
  const g1 = gate();
  useChat(fakeChat([], g1.hold));
  await startSummary(id);
  await waitFor(id, () => g1.waiting() >= 1, 'running');
  await assert.rejects(startSummary(id), (e: { status?: number; message: string }) => e.status === 409 && /正在進行中/.test(e.message));
  await assert.rejects(startAnalysis(id), (e: { status?: number }) => e.status === 409); // 分析不能在摘要進行中重跑
  assert.equal((await runs.getRun(id)).run.stages.analysis.status, 'done');
  g1.open();
  await waitFor(id, status('done'), 'done');
});

test('a manual topic fix is respected: a character sentence corrected to policy is sent', async () => {
  const labels = labelsFor().map(([id, l]): [string, Label] => [id, built.items.find((it) => it.id === id)!.speakerId === 'c1' ? { ...l, topic: 'character' } : l]);
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  const c1First = built.items.find((it) => it.speakerId === 'c1')!.id;
  await runs.completeStage(id, 'analysis', { candidates, labels, overrides: [], edits: { [c1First]: { topic: 'policy' } }, meta: { mode: 'jev', tokens: 1 }, complete: true, fingerprint: built.fingerprint, units: 4, groups });
  calls.length = 0;
  useChat(fakeChat());
  await startSummary(id);
  const g = await waitFor(id, status('done'), 'done');
  assert.deepEqual(g.summary.candidates[0].inputIds, [c1First]); // c1 只有這一句的主題被改成政策
});

test('a manual category fix is respected: the sentences sent follow the effective category', async () => {
  // 把 c2 的第一句（政見＋攻擊）改成自我宣揚：c2 這次就有一句要送
  const c2First = built.items.find((it) => it.speakerId === 'c2')!.id;
  const id = await readyRun({ overrides: [[c2First, 'acclaim']] });
  calls.length = 0;
  useChat(fakeChat());
  await startSummary(id);
  const g = await waitFor(id, status('done'), 'done');
  assert.deepEqual(g.summary.candidates[1].inputIds, [c2First]);
  assert.equal(calls.length, 3);
});
