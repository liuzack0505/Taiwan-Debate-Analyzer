// 步驟的工作（stage-jobs.ts）：開始、準備、背景工作、做完、失敗、取消、被重設後不再寫、登記一定清掉。
// 每一步（轉錄、切分單位、分析、政見摘要）都用同一套，所以這些只在這裡測一次
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, test, vi } from 'vitest';
import { full, speakersFile, summaryFile } from '../helpers/saved-run.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-stage-jobs-')), 'data');
const runs = await import('#lib/server/runs.ts');
const { cancelAll, cancelJob, cancelRequest, JobStopped, runInRequest, runningJob, startJob, trackRequest } =
  await import('#lib/server/stage-jobs.ts');
const { state } = await import('#lib/server/state.ts');

const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
afterEach(() => errors.mockClear());

const newRun = async () => (await runs.createRun({ source: { kind: 'paste' } })).id;
function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => (open = r));
  return {
    open,
    wait: (signal?: AbortSignal) =>
      new Promise<void>((r, j) => (p.then(r), signal?.addEventListener('abort', () => j(new Error('aborted'))))),
  };
}
async function ended(id: string) {
  for (let i = 0; i < 200 && state.stageJobs.has(id); i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(state.stageJobs.has(id), false, 'the job is unregistered');
  return runs.getRun(id);
}

test('start answers while the work runs; finish saves the result and the step is done before the progress says it is not running', async () => {
  const id = await newRun();
  const g = gate();
  let seenAfterFinish: { running: boolean; file: boolean } | undefined;
  const run = await startJob(id, 'transcript', {
    work: async (job) => {
      await job.progress({ phase: 'x', done: 1, total: 2 });
      await g.wait();
      assert.ok(await job.finish({ cues: [] }));
      seenAfterFinish = {
        running: runs.liveProgress(id).running,
        file: existsSync(path.join(runs.runsDir(), id, 'transcript.json')),
      };
    },
  });
  assert.equal(run.stages.transcript.status, 'running');
  assert.equal(runningJob(id), 'transcript');
  assert.deepEqual(runs.liveProgress(id), {
    running: true,
    stage: 'transcript',
    progress: { phase: 'x', done: 1, total: 2 },
  });
  g.open();
  const got = await ended(id);
  assert.equal(got.run.stages.transcript.status, 'done');
  assert.deepEqual(got.transcript, { cues: [] });
  assert.deepEqual(seenAfterFinish, { running: false, file: true });
  assert.equal(errors.mock.calls.length, 0);
});

test('a second start is refused while the first runs', async () => {
  const id = await newRun();
  const g = gate();
  await startJob(id, 'units', { work: async (job) => (await g.wait(), void (await job.finish())) });
  await assert.rejects(
    startJob(id, 'units', { work: async () => {} }),
    (e: Error & { status?: number }) => e.status === 409 && /「切分單位」進行中/.test(e.message),
  );
  await assert.rejects(
    startJob(id, 'analysis', { work: async () => {} }),
    (e: Error & { status?: number }) => e.status === 409,
  );
  g.open();
  assert.equal((await ended(id)).run.stages.units.status, 'done');
});

test('a failing prepare marks the step failed, unregisters and throws to the request', async () => {
  const id = await newRun();
  let worked = false;
  await assert.rejects(
    startJob(id, 'summary', {
      prepare: async () => {
        throw new Error('準備失敗');
      },
      work: async () => void (worked = true),
    }),
    /準備失敗/,
  );
  const got = await ended(id);
  assert.equal(got.run.stages.summary.status, 'failed');
  assert.equal(got.run.stages.summary.error, '準備失敗');
  assert.equal(worked, false);
});

test('a work error marks the step failed with its message (and failText) and is logged', async () => {
  const id = await newRun();
  await startJob(id, 'analysis', {
    work: async () => {
      throw new Error('壞了');
    },
    failText: (m) => `${m}（3 句）`,
  });
  const got = await ended(id);
  assert.equal(got.run.stages.analysis.status, 'failed');
  assert.equal(got.run.stages.analysis.error, '壞了（3 句）');
  assert.equal(errors.mock.calls.length, 1);
});

test('a cancel is told from the signal only: 「已取消」, with failText, not logged', async () => {
  const id = await newRun();
  await startJob(id, 'analysis', {
    work: async (job) => {
      await gate().wait(job.signal); // 任何錯誤都可以：取消看的是 signal
    },
    failText: (m) => `${m}（已標記 1 / 預期 2 句）`,
  });
  assert.throws(
    () => cancelJob(id, 'units'),
    (e: Error & { status?: number }) => e.status === 404 && /「切分單位」/.test(e.message),
  );
  cancelJob(id, 'analysis');
  const got = await ended(id);
  assert.equal(got.run.stages.analysis.status, 'failed');
  assert.equal(got.run.stages.analysis.error, '已取消（已標記 1 / 預期 2 句）');
  assert.equal(errors.mock.calls.length, 0);
  assert.throws(
    () => cancelJob(id, 'analysis'),
    (e: Error & { status?: number }) => e.status === 404,
  );
});

test('after the step stopped running, the job writes nothing; JobStopped ends it quietly', async () => {
  const id = await newRun();
  const g = gate();
  let saved: boolean[] = [];
  await startJob(id, 'summary', {
    work: async (job) => {
      saved.push(await job.save(() => summaryFile({ model: 'm1' })));
      await g.wait();
      saved.push(await job.save(() => summaryFile({ model: 'm2' })));
      saved.push(await job.finish(summaryFile({ model: 'm3' })));
      throw new JobStopped();
    },
  });
  for (let i = 0; i < 100 && !saved.length; i++) await new Promise((r) => setTimeout(r, 5));
  await runs.setStage(id, 'summary', { status: 'pending' }, { owner: 'summary' }); // 像被重設：這一步不在跑了
  g.open();
  const got = await ended(id);
  assert.deepEqual(saved, [true, false, false]);
  assert.equal(got.run.stages.summary.status, 'pending');
  assert.deepEqual(got.summary, summaryFile({ model: 'm1' }));
  assert.equal(errors.mock.calls.length, 0);
});

test('work that ends without finish or fail leaves the step failed so it can start again', async () => {
  const id = await newRun();
  await startJob(id, 'units', { work: async () => {} });
  const got = await ended(id);
  assert.equal(got.run.stages.units.status, 'failed');
  assert.equal(got.run.stages.units.error, '這一步沒有做完');
});

test('job.fail and job.reset: an expected failure is not logged; reset makes a later step pending and removes its file', async () => {
  const id = await newRun();
  await runs.completeStage(id, 'summary', summaryFile());
  await startJob(id, 'analysis', {
    prepare: async (job) => job.reset('summary'),
    work: async (job) => void (await job.fail('2 位候選人沒有做成')),
  });
  await assert.rejects(
    startJob(id, 'units', { prepare: async (job) => job.reset('transcript'), work: async () => {} }),
    /只能重設後面的步驟/,
  );
  const got = await ended(id);
  assert.equal(got.run.stages.analysis.error, '2 位候選人沒有做成');
  assert.equal(got.run.stages.summary.status, 'pending');
  assert.equal(got.summary, null);
  assert.equal(errors.mock.calls.length, 0);
});

test('runInRequest marks the step running, then done with the result; on failure or abort it marks failed and rethrows', async () => {
  const id = await newRun();
  let sawRunning = false;
  const out = await runInRequest(id, 'speakers', async () => {
    sawRunning = full(await runs.getRun(id)).run.stages.speakers.status === 'running';
    return { result: { ok: 1 }, data: speakersFile(), extra: { candidates: [{ id: 'c1', number: 1, name: '甲' }] } };
  });
  assert.deepEqual(out, { ok: 1 });
  assert.ok(sawRunning);
  let got = full(await runs.getRun(id));
  assert.equal(got.run.stages.speakers.status, 'done');
  assert.equal(got.run.candidates[0].name, '甲');
  await assert.rejects(
    runInRequest(id, 'speakers', async () => {
      throw new Error('模型壞了');
    }),
    /模型壞了/,
  );
  got = full(await runs.getRun(id));
  assert.equal(got.run.stages.speakers.error, '模型壞了');
  await assert.rejects(
    runInRequest(id, 'speakers', async () => {
      cancelRequest(id);
      throw new Error('aborted');
    }),
  );
  assert.equal(full(await runs.getRun(id)).run.stages.speakers.error, '已取消');
  assert.equal(state.requestJobs.has(id), false);
});

test('a new request job aborts the old one; cancelAll stops the step job and the request job', async () => {
  const id = await newRun();
  const first = trackRequest(id);
  const second = trackRequest(id);
  assert.ok(first.signal.aborted);
  first.end(); // 舊的結束時不會拿掉新的
  assert.equal(state.requestJobs.has(id), true);
  await startJob(id, 'analysis', { work: (job) => gate().wait(job.signal) });
  cancelAll(id);
  assert.ok(second.signal.aborted);
  assert.equal(state.requestJobs.has(id), false);
  assert.equal(state.stageJobs.has(id), false); // 刪除分析時馬上拿掉
  for (let i = 0; i < 100 && full(await runs.getRun(id)).run.stages.analysis.status === 'running'; i++)
    await new Promise((r) => setTimeout(r, 5));
  assert.equal(full(await runs.getRun(id)).run.stages.analysis.error, '已取消');
  second.end();
});

test('only stage-jobs.ts passes an owner to the run store', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|svelte)$/.test(f)) files.push(p);
    }
  };
  walk(path.resolve('src'));
  const allowed = new Set([path.resolve('src/lib/server/stage-jobs.ts'), path.resolve('src/lib/server/runs.ts')]);
  const offenders = files.filter((f) => !allowed.has(f) && /\bowner\b/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(offenders, []);
});
