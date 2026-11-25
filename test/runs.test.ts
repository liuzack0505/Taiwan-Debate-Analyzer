import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';

const base = mkdtempSync(path.join(tmpdir(), 'debate-runs-'));
process.env.DATA_DIR = path.join(base, 'data');
const { INTERRUPTED, completeStage, createRun, runsDir, getRun, isRunId, listRuns, recordStage, recoverInterrupted, setStage, updateStageFileWhileRunning } = await import('../src/lib/server/runs.ts');

const youtube = { kind: 'youtube' as const, url: 'https://youtu.be/dQw4w9WgXcQ', videoId: 'dQw4w9WgXcQ', title: 'T' };
const cues = [{ start: 0, end: 2, text: 'hi' }];

test('createRun makes data/<uuid>/run.json with five pending steps and validates the source', async () => {
  const run = await createRun({ source: youtube });
  assert.ok(isRunId(run.id));
  assert.equal(run.version, 1);
  assert.deepEqual(Object.keys(run.stages), ['transcript', 'speakers', 'units', 'analysis', 'summary']);
  assert.ok(Object.values(run.stages).every((s) => s.status === 'pending'));
  assert.ok(existsSync(path.join(runsDir(), run.id, 'run.json')));
  assert.deepEqual(run.candidates, []);
  // @ts-expect-error 不合法的來源種類
  await assert.rejects(createRun({ source: { kind: 'tv' } }), /source\.kind/);
  await assert.rejects(createRun({}), /source\.kind/);
  const other = await createRun({ source: { kind: 'paste' } });
  assert.notEqual(other.id, run.id); // 每次新的 uuid
});

test('setStage records running, done and failed with times and the error text', async () => {
  const { id } = await createRun({ source: youtube });
  let run = await setStage(id, 'transcript', { status: 'running' });
  assert.equal(run.stages.transcript.status, 'running');
  assert.ok(run.stages.transcript.startedAt);
  run = await setStage(id, 'transcript', { status: 'failed', error: '網路斷了' });
  assert.equal(run.stages.transcript.status, 'failed');
  assert.equal(run.stages.transcript.error, '網路斷了');
  assert.ok(run.stages.transcript.finishedAt && run.stages.transcript.startedAt);
  run = await setStage(id, 'transcript', { status: 'done' });
  assert.equal(run.stages.transcript.error, undefined);
  // @ts-expect-error 不合法的步驟
  await assert.rejects(setStage(id, 'nope', { status: 'done' }), /未知的步驟/);
  // @ts-expect-error 不合法的狀態
  await assert.rejects(setStage(id, 'speakers', { status: 'weird' }), /status 必須是/);
});

test('completeStage saves the result with the step, getRun returns everything, candidates and source are updated', async () => {
  const { id } = await createRun({ source: { kind: 'paste' } });
  await completeStage(id, 'transcript', { title: '貼上的逐字稿', cues }, { source: { title: '貼上的逐字稿' } });
  await completeStage(id, 'speakers', { segments: [], speakers: ['mod'] }, { candidates: [{ id: 'c1', name: '侯友宜' }] });
  const got = await getRun(id);
  assert.equal(got.run.stages.transcript.status, 'done');
  assert.equal(got.run.stages.speakers.status, 'done');
  assert.equal(got.run.stages.analysis.status, 'pending');
  assert.deepEqual(got.transcript.cues, cues);
  assert.deepEqual(got.speakers.speakers, ['mod']);
  assert.equal(got.analysis, null);
  assert.deepEqual(got.run.candidates, [{ id: 'c1', name: '侯友宜' }]);
  assert.equal(got.run.source.title, '貼上的逐字稿');
  await assert.rejects(getRun('00000000-0000-4000-8000-000000000000'), (e: { status?: number }) => e.status === 404);
});

test('finishing an earlier step again discards the later steps (state and file)', async () => {
  const { id } = await createRun({ source: youtube });
  await completeStage(id, 'transcript', { cues });
  await completeStage(id, 'speakers', { speakers: ['mod'] });
  await completeStage(id, 'analysis', { labels: [] });
  assert.ok(existsSync(path.join(runsDir(), id, 'analysis.json')));
  const run = await completeStage(id, 'speakers', { speakers: ['c1'] }); // 重新切分
  assert.equal(run.stages.analysis.status, 'pending');
  assert.ok(!existsSync(path.join(runsDir(), id, 'analysis.json')));
  assert.equal(run.stages.transcript.status, 'done'); // 前面的不動
  assert.deepEqual((await getRun(id)).speakers.speakers, ['c1']);
});

test('listRuns is newest first, ignores foreign folders and survives corrupt or unknown-version runs', async () => {
  const a = await createRun({ source: { kind: 'paste' } });
  await new Promise((r) => setTimeout(r, 5));
  const b = await createRun({ source: { kind: 'sample' } });
  const bad = '11111111-1111-4111-8111-111111111111';
  mkdirSync(path.join(runsDir(), bad), { recursive: true });
  writeFileSync(path.join(runsDir(), bad, 'run.json'), '{ 這不是 json');
  const old = '22222222-2222-4222-8222-222222222222';
  mkdirSync(path.join(runsDir(), old), { recursive: true });
  writeFileSync(path.join(runsDir(), old, 'run.json'), JSON.stringify({ version: 99, id: old, stages: {} }));
  mkdirSync(path.join(runsDir(), 'not-a-run'), { recursive: true });
  const list = await listRuns();
  const ids = list.map((r) => r.id);
  assert.ok(ids.indexOf(b.id) < ids.indexOf(a.id));
  assert.ok(!ids.includes('not-a-run'));
  const bads = list.filter((r) => r.unreadable);
  assert.deepEqual(bads.map((r) => r.id).sort(), [bad, old].sort());
  assert.equal(list.at(-1)!.unreadable, true); // 讀不了的排最後
  assert.equal(list[0].stages!.transcript.status, 'pending');
});

test('ids that are not uuids are refused and nothing outside data/ is touched', async () => {
  const sentinel = path.join(base, 'outside.json');
  writeFileSync(sentinel, '{}');
  for (const evil of ['../outside', '..', '../../etc', 'a/b', '', undefined, 'x'.repeat(36), '11111111-1111-4111-8111-111111111111/../..'] as string[]) {
    await assert.rejects(getRun(evil), (e: { status?: number }) => e.status === 400);
    await assert.rejects(setStage(evil, 'transcript', { status: 'done' }), (e: { status?: number }) => e.status === 400);
    await assert.rejects(completeStage(evil, 'transcript', { cues }), (e: { status?: number }) => e.status === 400);
  }
  assert.equal(readFileSync(sentinel, 'utf8'), '{}');
  assert.ok(!existsSync(path.join(base, 'transcript.json')));
  assert.ok(!existsSync(path.join(base, 'run.json')));
  assert.equal(isRunId('../x'), false);
});

test('recoverInterrupted turns steps left running into failed so they can be started again', async () => {
  const { id } = await createRun({ source: youtube });
  await setStage(id, 'transcript', { status: 'done' }); // 先完成前面的（完成會讓後面的步驟回到 pending）
  await setStage(id, 'speakers', { status: 'running' });
  const n = await recoverInterrupted();
  assert.ok(n >= 1);
  const { run } = await getRun(id);
  assert.equal(run.stages.speakers.status, 'failed');
  assert.equal(run.stages.speakers.error, INTERRUPTED);
  assert.equal(run.stages.transcript.status, 'done');
  assert.equal(await recoverInterrupted(), 0); // 再跑一次不會再改
});

test('concurrent writes to one run are serialised: run.json stays valid and no temp files are left', async () => {
  const { id } = await createRun({ source: youtube });
  await Promise.all([
    ...Array.from({ length: 15 }, (_, i) => setStage(id, 'speakers', { status: i % 2 ? 'running' : 'failed', error: `e${i}` })),
    completeStage(id, 'transcript', { cues }),
    setStage(id, 'analysis', { status: 'running' }),
  ]);
  const { run, transcript } = await getRun(id);
  assert.equal(run.stages.transcript.status, 'done');
  assert.deepEqual(transcript.cues, cues);
  // 逐字稿完成會讓後面的步驟回到 pending（佇列照順序執行：先 15 次切分狀態，再逐字稿完成，最後分析 running）
  assert.equal(run.stages.speakers.status, 'pending');
  assert.equal(run.stages.analysis.status, 'running');
  assert.ok(readdirSync(path.join(runsDir(), id)).every((f) => !f.endsWith('.tmp')));
});

test('recordStage marks running, then done with the saved result; on failure or abort it marks failed and rethrows', async () => {
  const { id } = await createRun({ source: youtube });
  let sawRunning = false;
  const out = await recordStage(id, 'transcript', async () => {
    sawRunning = (await getRun(id)).run.stages.transcript.status === 'running';
    return { result: { ok: 1 }, data: { cues }, extra: { source: { title: '標題' } } };
  });
  assert.deepEqual(out, { ok: 1 });
  assert.ok(sawRunning);
  let got = await getRun(id);
  assert.equal(got.run.stages.transcript.status, 'done');
  assert.deepEqual(got.transcript.cues, cues);
  assert.equal(got.run.source.title, '標題');

  await assert.rejects(recordStage(id, 'speakers', async () => { throw new Error('模型壞了'); }), /模型壞了/);
  got = await getRun(id);
  assert.equal(got.run.stages.speakers.status, 'failed');
  assert.equal(got.run.stages.speakers.error, '模型壞了');
  assert.equal(got.speakers, null); // 沒有存結果

  const ac = new AbortController();
  await assert.rejects(recordStage(id, 'speakers', async () => { ac.abort(); throw new Error('aborted'); }, { signal: ac.signal }));
  assert.equal((await getRun(id)).run.stages.speakers.error, '已取消');
  // @ts-expect-error 這個步驟根本不會開始，所以沒有回傳結果
  await assert.rejects(recordStage('../x', 'speakers', async () => ({})), (e: { status?: number }) => e.status === 400);
});

// ---- 切分單位和政見摘要 ----

test('redoing the speakers keeps units.json and sets the unit step pending; completing the unit step resets the analysis and the summary', async () => {
  const { id } = await createRun({ source: youtube });
  await completeStage(id, 'transcript', { cues });
  await completeStage(id, 'speakers', { speakers: ['mod'] });
  await completeStage(id, 'units', { model: 'm', turns: [] });
  await completeStage(id, 'analysis', { labels: [] });
  await completeStage(id, 'summary', { model: 'm', at: 't', candidates: [] });
  let run = await completeStage(id, 'speakers', { speakers: ['c1'] });
  assert.equal(run.stages.units.status, 'pending');
  assert.ok(existsSync(path.join(runsDir(), id, 'units.json')), '單位留著，沒改到的輪次還用得上');
  assert.ok(!existsSync(path.join(runsDir(), id, 'analysis.json')));
  await completeStage(id, 'analysis', { labels: [] });
  run = await completeStage(id, 'units', { model: 'm', turns: [] });
  assert.equal(run.stages.analysis.status, 'pending');
  assert.equal(run.stages.summary.status, 'pending');
  assert.ok(!existsSync(path.join(runsDir(), id, 'analysis.json')));
  // 重做逐字稿：單位也丟掉
  run = await completeStage(id, 'transcript', { cues });
  assert.ok(!existsSync(path.join(runsDir(), id, 'units.json')));
});

test('redoing the analysis, the speakers or the transcript removes the summary file and sets the step pending', async () => {
  for (const earlier of ['analysis', 'speakers', 'transcript'] as const) {
    const { id } = await createRun({ source: youtube });
    await completeStage(id, 'transcript', { cues });
    await completeStage(id, 'speakers', { speakers: ['mod'] });
    await completeStage(id, 'analysis', { labels: [] });
    await completeStage(id, 'summary', { model: 'm', at: 't', candidates: [] });
    assert.ok(existsSync(path.join(runsDir(), id, 'summary.json')));
    assert.equal((await getRun(id)).summary.model, 'm');
    const run = await completeStage(id, earlier, earlier === 'analysis' ? { labels: [] } : earlier === 'speakers' ? { speakers: ['c1'] } : { cues });
    assert.equal(run.stages.summary.status, 'pending', earlier);
    assert.ok(!existsSync(path.join(runsDir(), id, 'summary.json')), earlier);
  }
});

test('completing the analysis with keepLater keeps the summary (state and file)', async () => {
  const { id } = await createRun({ source: youtube });
  await completeStage(id, 'transcript', { cues });
  await completeStage(id, 'speakers', { speakers: ['mod'] });
  await completeStage(id, 'analysis', { labels: [] });
  await completeStage(id, 'summary', { model: 'm', at: 't', candidates: [] });
  const run = await completeStage(id, 'analysis', { labels: [1] }, { keepLater: true });
  assert.equal(run.stages.analysis.status, 'done');
  assert.equal(run.stages.summary.status, 'done');
  const g = await getRun(id);
  assert.deepEqual(g.analysis, { labels: [1] });
  assert.equal(g.summary.model, 'm');
});

test('completing the summary resets nothing else; a summary left running is marked failed (interrupted) after a restart', async () => {
  const { id } = await createRun({ source: youtube });
  await completeStage(id, 'transcript', { cues });
  await completeStage(id, 'speakers', { speakers: ['mod'] });
  await completeStage(id, 'analysis', { labels: [] });
  await setStage(id, 'summary', { status: 'running' });
  await recoverInterrupted();
  const { run } = await getRun(id);
  assert.equal(run.stages.summary.status, 'failed');
  assert.equal(run.stages.summary.error, INTERRUPTED);
  assert.equal(run.stages.analysis.status, 'done');
  await completeStage(id, 'summary', { model: 'm', at: 't', candidates: [] });
  assert.equal((await getRun(id)).run.stages.analysis.status, 'done');
});

test('updateStageFileWhileRunning writes only while the step is running', async () => {
  const { id } = await createRun({ source: youtube });
  await completeStage(id, 'transcript', { cues });
  await completeStage(id, 'speakers', { speakers: ['mod'] });
  await completeStage(id, 'analysis', { labels: [] });
  assert.equal(await updateStageFileWhileRunning(id, 'summary', () => ({ n: 1 })), null); // 還沒開始：不寫
  assert.ok(!existsSync(path.join(runsDir(), id, 'summary.json')));
  await setStage(id, 'summary', { status: 'running' });
  assert.deepEqual(await updateStageFileWhileRunning(id, 'summary', (cur) => ({ n: (cur?.n ?? 0) + 1 })), { n: 1 });
  assert.deepEqual(await updateStageFileWhileRunning(id, 'summary', (cur) => ({ n: cur.n + 1 })), { n: 2 });
  await completeStage(id, 'speakers', { speakers: ['c1'] }); // 前面的步驟重新做完：摘要回到 pending
  assert.equal(await updateStageFileWhileRunning(id, 'summary', () => ({ n: 99 })), null);
  assert.ok(!existsSync(path.join(runsDir(), id, 'summary.json')));
});
