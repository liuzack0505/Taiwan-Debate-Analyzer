import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { splitUnits } from '../../helpers/units.ts';
import { full, speakersFile } from '../../helpers/saved-run.ts';

process.env.MOCK = '1';
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-analysis-')), 'data');
process.env.ANALYSIS_BATCH = '10';
process.env.ANALYSIS_BATCH_DELAY_MS = '40'; // 慢一點，測試才有辦法在中途取消

const { buildSentences, segmentsFromMarks, speakersFromMarks, marksFromSpeakers } = await import(
  '#lib/rule/segment.ts'
);
const runs = await import('#lib/server/runs.ts');
type FullRun = import('../../helpers/saved-run.ts').FullRun;
type Cue = import('#lib/definition/type/cue.ts').Cue;
type Candidate = import('#lib/definition/type/speaker.ts').Candidate;
const { buildItems, startAnalysis } = await import('#lib/server/analysis/analysis-job.ts');
const { cancelJob, runningJob } = await import('#lib/server/stage-jobs.ts');
const cancelAnalysis = (id: string) => cancelJob(id, 'analysis');
const isAnalyzing = (id: string) => runningJob(id) === 'analysis';

const sample = JSON.parse(readFileSync(new URL('../../../static/sample.json', import.meta.url), 'utf8')) as {
  cues: Cue[];
  candidates: { name: string; number?: number | null }[];
  speakers: string[];
};
const truth: string[] = JSON.parse(
  readFileSync(new URL('../../../scripts/sample-truth.json', import.meta.url), 'utf8'),
);
const candidates = sample.candidates.map(
  (c, i): Candidate => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }),
);
const transcript = { cues: sample.cues };
const speakers = speakersFile({ candidates, speakers: truth });
const file = (id: string, name: string) => path.join(runs.runsDir(), id, name);

// 一筆切分完成、可以分析的分析
async function readyRun() {
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  await splitUnits(id); // 分析要先切好單位
  return id;
}
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 200; i++) {
    const g = full(await runs.getRun(id));
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const failed = (g: FullRun) => g.run.stages.analysis.status === 'failed';
const done = (g: FullRun) => g.run.stages.analysis.status === 'done';
const total = buildItems({ transcript, speakers }).items.length; // 模擬模式退回一句一個單位，所以和沒有分組時一樣多

test('buildItems: sentences come from the saved files and only candidate sentences are items', () => {
  const { items, sents } = buildItems({ transcript, speakers });
  const direct = buildSentences(sample.cues, truth);
  assert.deepEqual(
    sents.map((s) => [s.id, s.text]),
    direct.map((s) => [s.id, s.text]),
  );
  assert.equal(items.length, direct.filter((s) => s.speaker.startsWith('c')).length);
  assert.ok(items.length > 20, '要夠多句才能分成好幾批');
  assert.ok(items.every((i) => /^c\d$/.test(i.speakerId)));
  assert.ok(items.find((i) => i.context.length)?.context.every((c) => /：/.test(c)));
});

test('a complete analysis is saved as done with every candidate sentence labelled', async () => {
  const id = await readyRun();
  const run = await startAnalysis(id);
  assert.equal(run.stages.analysis.status, 'running');
  const g = await waitFor(id, done, 'done');
  assert.equal(g.analysis.complete, true);
  const raw = g.analysis as unknown as Record<string, unknown>;
  assert.deepEqual([raw.units, raw.ends, raw.candidates], [undefined, undefined, undefined]); // 沒有程式讀的欄位不存
  assert.equal(g.analysis.labels.length, total);
  assert.equal(g.run.stages.analysis.progress, undefined); // 結束後進度被清掉
  assert.ok(!isAnalyzing(id));
});

test('cancel keeps the labels of finished batches; continue classifies only the rest', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.analysis?.labels.length >= 10 && g.run.stages.analysis.progress, 'first batch saved');
  cancelAnalysis(id);
  const g = await waitFor(id, failed, 'failed');
  assert.match(g.run.stages.analysis.error!, /已取消.*已標記 \d+ \/ 預期 \d+ 句/);
  assert.equal(g.analysis.complete, false);
  const kept = g.analysis.labels.length;
  assert.ok(kept >= 10 && kept < total, `部分結果 ${kept} / ${total}`);

  const run = await startAnalysis(id, { mode: 'continue' });
  assert.equal(run.stages.analysis.progress!.done, kept); // 從已標記的句數接著做，不是從 0
  const fin = await waitFor(id, done, 'done after continue');
  assert.equal(fin.analysis.complete, true);
  assert.equal(fin.analysis.labels.length, total);
  const before = new Map(g.analysis.labels);
  for (const [sid, l] of fin.analysis.labels) if (before.has(sid)) assert.deepEqual(l, before.get(sid)); // 先前的標記沒被改
});

test('restart discards the partial labels and classifies everything again', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.analysis?.labels.length >= 10, 'first batch');
  cancelAnalysis(id);
  await waitFor(id, failed, 'failed');
  const run = await startAnalysis(id, { mode: 'restart' });
  assert.equal(run.stages.analysis.progress!.done, 0);
  const fin = await waitFor(id, done, 'done after restart');
  assert.equal(fin.analysis.labels.length, total);
});

test('continue is refused without partial labels, or when the sentences changed', async () => {
  const id = await readyRun();
  await assert.rejects(startAnalysis(id, { mode: 'continue' }), { status: 409 }); // 還沒有任何結果
  await startAnalysis(id);
  await waitFor(id, (g) => g.analysis?.labels.length >= 10, 'first batch');
  cancelAnalysis(id);
  await waitFor(id, failed, 'failed');
  const a = JSON.parse(readFileSync(file(id, 'analysis.json'), 'utf8'));
  writeFileSync(file(id, 'analysis.json'), JSON.stringify({ ...a, fingerprint: 'other' }));
  await assert.rejects(startAnalysis(id, { mode: 'continue' }), { status: 409, message: /無法接續/ });
  assert.equal(full(await runs.getRun(id)).run.stages.analysis.status, 'failed'); // 被拒絕不會動到狀態
  const fin = await (async () => {
    await startAnalysis(id, { mode: 'restart' });
    return waitFor(id, done, 'done');
  })();
  assert.equal(fin.analysis.labels.length, total);
});

test('a second start while running is refused and the first keeps going', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await assert.rejects(startAnalysis(id), { status: 409 });
  await assert.rejects(runs.setStage(id, 'analysis', { status: 'running' }), { status: 409 });
  await assert.rejects(runs.setStage(id, 'speakers', { status: 'running' }), { status: 409 }); // 後面的步驟在跑，不能重新切分
  assert.equal((await waitFor(id, done, 'done')).analysis.labels.length, total);
});

test('analysis needs transcript and speakers first', async () => {
  const { id: bare } = await runs.createRun({ source: { kind: 'paste' } });
  await assert.rejects(startAnalysis(bare), { status: 409, message: /先完成/ });
});

test('overrides edited during the run survive the job; recoverInterrupted keeps the partial labels', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.analysis?.labels.length >= 10, 'first batch');
  await runs.updateStageFile(id, 'analysis', (cur) => (cur ? { ...cur, overrides: [['s0', 'other']] } : undefined));
  const fin = await waitFor(id, done, 'done');
  assert.deepEqual(fin.analysis.overrides, [['s0', 'other']]);

  const id2 = await readyRun();
  await startAnalysis(id2);
  await waitFor(id2, (g) => g.analysis?.labels.length >= 10, 'first batch');
  cancelAnalysis(id2);
  await waitFor(id2, failed, 'failed');
  await runs.setStage(id2, 'analysis', { status: 'running' }); // 伺服器被停掉時的狀態：running 卻沒有工作在跑
  await runs.recoverInterrupted();
  const g = full(await runs.getRun(id2));
  assert.equal(g.run.stages.analysis.status, 'failed');
  assert.equal(g.run.stages.analysis.error, runs.INTERRUPTED);
  assert.ok(existsSync(file(id2, 'analysis.json')));
  assert.ok(g.analysis.labels.length >= 10);
});

test('buildItems: each item carries the next 2 units as contextAfter in the same format as context', () => {
  const { items, sents } = buildItems({ transcript, speakers });
  const mid = items.find((i) => i.context.length && i.contextAfter!.length === 2);
  assert.ok(mid);
  assert.ok(mid.contextAfter!.every((c) => /：/.test(c)));
  const last = sents.at(-1);
  const lastItem = items.find((i) => i.id === last!.id);
  if (lastItem) assert.deepEqual(lastItem.contextAfter, []);
  assert.ok(items.every((i) => i.contextAfter!.length <= 2));
});

test('buildItems: a stretch the user marked as skip is not classified, and marks derive the same items as the plain speakers', () => {
  // truth 的講者轉成標記，再在候選人發言中間標一段略過
  const marks = marksFromSpeakers(truth);
  const plain = buildItems({
    transcript,
    speakers: {
      candidates,
      speakers: speakersFromMarks(marks, truth.length),
      segments: segmentsFromMarks(marks, candidates, sample.cues),
    },
  });
  assert.deepEqual(
    plain.items.map((i) => [i.id, i.text]),
    buildItems({ transcript, speakers }).items.map((i) => [i.id, i.text]),
  );
  const first = marks.find((m) => m.speaker.startsWith('c'))!;
  const skipFrom = first.cue + 1;
  const skipTo = first.cue + 4;
  const next = marks.find((m) => m.cue > skipTo);
  const withSkip = [
    ...marks.filter((m) => m.cue < skipFrom),
    { cue: skipFrom, speaker: 'skip' },
    { cue: skipTo + 1, speaker: first.speaker },
    ...marks.filter((m) => m.cue > skipTo + 1),
  ];
  const sp = {
    candidates,
    speakers: speakersFromMarks(withSkip, truth.length),
    segments: segmentsFromMarks(withSkip, candidates, sample.cues),
  };
  const skipped = buildItems({ transcript, speakers: sp });
  const skippedText = sample.cues
    .slice(skipFrom, skipTo + 1)
    .map((c) => c.text)
    .join('');
  assert.ok(skippedText.length > 10 && next);
  assert.ok(
    !skipped.items.some((i) => skippedText.includes(i.text.slice(0, 8)) && i.text.length > 8),
    '略過的內容不會送去分類',
  );
  assert.ok(skipped.items.length < plain.items.length);
});

test('the analysis uses the units of the unit step and refuses to start without them', async () => {
  // 沒有切分單位：不能開始，訊息說要先做那一步
  const { id: bare } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(bare, 'transcript', transcript);
  await runs.completeStage(bare, 'speakers', speakers, { candidates });
  await assert.rejects(
    startAnalysis(bare),
    (e: Error & { status?: number }) => e.status === 409 && /切分單位/.test(e.message),
  );
  // 舊紀錄：「切分單位」標成做完，但沒有 units.json：改回還沒做
  await runs.setStage(bare, 'units', { status: 'done' });
  await assert.rejects(startAnalysis(bare), /切分單位/);
  assert.equal(full(await runs.getRun(bare)).run.stages.units.status, 'pending');
  // 每一輪一個單位：分析就用這個分組
  const { currentPlan } = await import('#lib/server/units-job.ts');
  const { turns } = currentPlan({ transcript, speakers }, null);
  const file = {
    model: 'test',
    turns: turns.map((t) => ({
      speaker: t.speaker,
      from: t.cues[0],
      to: t.cues.at(-1)!,
      starts: [t.cues[0]],
      fallback: false,
    })),
  };
  await runs.completeStage(bare, 'units', file);
  await startAnalysis(bare);
  const g = await waitFor(bare, done, 'done');
  assert.deepEqual(
    g.analysis.groups,
    turns.map((t) => t.cues[0]),
  );
  assert.equal(g.analysis.split!.model, 'test');
});
