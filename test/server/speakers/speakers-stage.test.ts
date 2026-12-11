// 講者這一步的動作（src/lib/server/speakers/speakers-stage.ts），直接呼叫、不開 HTTP 伺服器：
// 檢查（範例、還沒有講者）、重新找的合併和花費、取消重新找（什麼都不存）、沒有 runId 的第一次建議
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, test } from 'vitest';
import { speakersFile } from '../../helpers/saved-run.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-speakers-stage-')), 'data');
process.env.OPENROUTER_API_KEY = 'test';

const runs = await import('#lib/server/runs.ts');
const stage = await import('#lib/server/speakers/speakers-stage.ts');
const { cancelRequest } = await import('#lib/server/stage-jobs.ts');
const { fakeModel, routeModel } = await import('../../helpers/model.ts');
type CallOptions = import('#lib/server/model-call.ts').CallOptions;
type RunError = import('#lib/server/runs.ts').RunError;

const cues = Array.from({ length: 6 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: `這是第${i}句，主持人陳主持請王小明和李大華兩位候選人發言。`,
}));
const saved = speakersFile({
  candidates: [{ id: 'c1', number: 1, name: '王小明' }],
  speakers: cues.map(() => 'c1'),
  marks: [{ cue: 0, speaker: 'c1' }],
  modelCost: 0.5,
});
const found = JSON.stringify({
  candidates: [
    { name: '王小明', number: 1 },
    { name: '李大華', number: 2 },
  ],
  moderator: '陳主持',
});

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});
const model = (handler: Parameters<typeof routeModel>[0]['candidates']) => {
  const f = fakeModel(routeModel({ candidates: handler }));
  restore = f.restore;
  return f;
};

async function runWith(kind: 'youtube' | 'sample', speakers = true) {
  const { id } = await runs.createRun({ source: { kind, url: 'https://example.com/x' } });
  await runs.completeStage(id, 'transcript', { cues });
  if (speakers) await runs.completeStage(id, 'speakers', saved, { candidates: saved.candidates });
  return id;
}

test('suggest and rediscover refuse a sample run (403) and a run without speakers (409)', async () => {
  const sample = await runWith('sample');
  await assert.rejects(stage.suggestAgain(sample), (e: RunError) => e.status === 403 && /不能重新建議/.test(e.message));
  await assert.rejects(stage.rediscover(sample), (e: RunError) => e.status === 403 && /不能重新找/.test(e.message));
  const bare = await runWith('youtube', false);
  await assert.rejects(stage.rediscover(bare), (e: RunError) => e.status === 409);
});

test('rediscover adds the new candidates, keeps the old ones, and adds the cost to the saved cost', async () => {
  const id = await runWith('youtube');
  model(() => ({ content: found, usage: { cost: 0.25 } }));
  const r = await stage.rediscover(id);
  assert.deepEqual(
    r.speakers.candidates.map((c) => c.name),
    ['王小明', '李大華'],
  );
  assert.equal(r.addedCandidates, 1);
  assert.equal(r.speakers.moderator, '陳主持');
  assert.equal(r.speakers.modelCost, 0.75);
});

test('rediscover can be cancelled: it stops the paid request and saves nothing', async () => {
  const id = await runWith('youtube');
  let asked!: () => void;
  const started = new Promise<void>((r) => (asked = r));
  model((_m, opts: CallOptions) => {
    asked();
    return new Promise((_, reject) => {
      if (opts.signal?.aborted) return reject(new Error('aborted'));
      opts.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });
  });
  const pending = stage.rediscover(id);
  await started;
  assert.equal(cancelRequest(id), true);
  await assert.rejects(pending, (e: RunError) => e.status === 409 && e.message === '已取消');
  const got = await runs.getRun(id);
  assert.deepEqual(
    got.speakers!.candidates.map((c) => c.name),
    ['王小明'],
  );
  assert.equal(got.speakers!.modelCost, 0.5);
});

test('the first suggestion without a run returns the found candidates, their cost and no warning', async () => {
  model(() => ({ content: found, usage: { cost: 0.1 } }));
  const r = await stage.discoverSpeakers({ cues });
  assert.deepEqual(
    r.candidates.map((c) => c.name),
    ['王小明', '李大華'],
  );
  assert.equal(r.modelCost, 0.1);
  assert.equal(r.warning, null);
  await assert.rejects(stage.discoverSpeakers({ cues: [] }), /cues 需為/);
});
