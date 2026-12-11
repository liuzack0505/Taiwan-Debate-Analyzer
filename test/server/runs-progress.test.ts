import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'debate-runs-progress-'));
process.env.DATA_DIR = path.join(dir, 'data');
const { createRun, getRun, listRuns, liveProgress, setProgress, setStage } = await import('#lib/server/runs.ts');

const onDisk = (id: string) =>
  JSON.parse(readFileSync(path.join(process.env.DATA_DIR!, 'runs', id, 'run.json'), 'utf8'));
const P = (done: number) => ({ phase: 'classify', done, total: 10 });

test('progress of a running step lives in memory only: getRun and the list show it, run.json never has it', async () => {
  const { id } = await createRun({ source: { kind: 'sample' } });
  assert.deepEqual(liveProgress(id), { running: false });

  await setStage(id, 'analysis', { status: 'running' });
  assert.deepEqual(liveProgress(id), { running: true, stage: 'analysis', progress: undefined }); // 剛開始、還沒回報
  await setProgress(id, 'analysis', P(3));
  assert.deepEqual(liveProgress(id), { running: true, stage: 'analysis', progress: P(3) });
  assert.deepEqual((await getRun(id)).run.stages.analysis.progress, P(3));
  assert.deepEqual((await listRuns()).find((r) => r.id === id)!.stages!.analysis.progress, P(3));
  assert.equal(onDisk(id).stages.analysis.progress, undefined, 'nothing about progress is written to run.json');
});

test('done, failed and cancelled steps clear the progress, and a late report after that is ignored', async () => {
  for (const patch of [
    { status: 'done' },
    { status: 'failed', error: 'boom' },
    { status: 'failed', error: '已取消（已標記 3 / 預期 10 句）' },
  ] as const) {
    const { id } = await createRun({ source: { kind: 'sample' } });
    await setStage(id, 'analysis', { status: 'running' });
    await setProgress(id, 'analysis', P(1));
    await setStage(id, 'analysis', patch, { owner: 'analysis' }); // 只有這一步自己的工作能結束它
    assert.deepEqual(liveProgress(id), { running: false });
    assert.equal((await getRun(id)).run.stages.analysis.progress, undefined);
    await setProgress(id, 'analysis', P(9)); // 取消後排隊中的回報
    assert.deepEqual(liveProgress(id), { running: false });
  }
});

test('reporting and reading progress never touch the run files', async () => {
  const { id } = await createRun({ source: { kind: 'sample' } });
  await setStage(id, 'analysis', { status: 'running' });
  rmSync(path.join(process.env.DATA_DIR!, 'runs', id), { recursive: true, force: true }); // 檔案都不在了，記憶體的進度照樣能報、能讀
  await setProgress(id, 'analysis', P(5));
  assert.deepEqual(liveProgress(id), { running: true, stage: 'analysis', progress: P(5) });
});

test('progress of a step is only accepted for the step that is running', async () => {
  const { id } = await createRun({ source: { kind: 'sample' } });
  await setStage(id, 'analysis', { status: 'running' });
  await setProgress(id, 'speakers', P(2));
  assert.equal((liveProgress(id) as { progress?: unknown }).progress, undefined);
});
