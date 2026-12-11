// 發佈：POST/GET/DELETE /api/runs/:id/publish 和 examples 資料夾（資料包、索引、重新發佈、取消、換地方）
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';
import { splitUnitsOver } from './helpers/units.ts';

const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as {
  cues: { text: string; start: number }[];
  candidates: { name: string; number?: number | null }[];
  speakers: string[];
};
const tmp = mkdtempSync(path.join(tmpdir(), 'debate-publish-'));
const dataDir = path.join(tmp, 'data');
const examples = path.join(tmp, 'examples');
const cs = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));

let app: RunningApp;
before(async () => {
  app = await startApp({ DATA_DIR: dataDir, EXAMPLES_DIR: examples, MOCK: '1', ANALYSIS_BATCH: '50' });
});
after(async () => {
  await app.stop();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = async (method: string, url: string, body?: unknown): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${app.url}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const waitDone = async (id: string) => {
  for (let i = 0; i < 300; i++) {
    if ((await api('GET', `/api/runs/${id}`)).body.run.stages.analysis.status === 'done') return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('分析沒有做完');
};
async function newRun(title = '第一場', { analyse = true } = {}) {
  const id = (await api('POST', '/api/runs', { source: { kind: 'sample', title, videoId: 'Uu0abOLw5bs' } })).body.run
    .id;
  await api('PUT', `/api/runs/${id}/transcript`, {
    title,
    videoId: 'Uu0abOLw5bs',
    cues: sample.cues,
    reference: 'secret reference',
  });
  await api('PUT', `/api/runs/${id}/speakers`, { candidates: cs, speakers: sample.speakers });
  if (analyse) {
    await splitUnitsOver(app.url, id); // 分析要先切好單位
    assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 202);
    await waitDone(id);
  }
  return id;
}
const bundleFile = (id: string) => JSON.parse(readFileSync(path.join(examples, `${id}.json`), 'utf8'));
const indexFile = () => JSON.parse(readFileSync(path.join(examples, 'index.json'), 'utf8'));

test('status codes: bad id 400, unknown run 404, analysis not done 409', async () => {
  assert.equal((await api('POST', '/api/runs/not-a-uuid/publish')).status, 400);
  assert.equal((await api('GET', '/api/runs/not-a-uuid/publish')).status, 400);
  assert.equal((await api('POST', '/api/runs/00000000-0000-4000-8000-000000000000/publish')).status, 404);
  assert.equal((await api('GET', '/api/runs/00000000-0000-4000-8000-000000000000/publish')).status, 404);
  assert.equal((await api('DELETE', '/api/runs/00000000-0000-4000-8000-000000000000/publish')).status, 404);
  const id = await newRun('沒分析', { analyse: false });
  assert.equal((await api('POST', `/api/runs/${id}/publish`)).status, 409);
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'none');
  assert.equal(existsSync(path.join(examples, 'index.json')), false); // 失敗不會留下任何檔案
});

test('publish writes the bundle and the index; the bundle has the public fields and nothing private', async () => {
  const id = await newRun('新港市長候選人');
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'none'); // 還沒有索引檔也行
  const r = await api('POST', `/api/runs/${id}/publish`);
  assert.equal(r.status, 200);
  assert.equal(r.body.state, 'current');
  const b = bundleFile(id);
  assert.equal(b.version, 6);
  assert.equal(b.title, '新港市長候選人');
  assert.equal(b.videoId, 'Uu0abOLw5bs');
  assert.equal(b.candidates.length, 3);
  assert.ok(b.sentences.length > 20);
  assert.ok(Object.keys(b.labels).length > 10);
  // 分析有交鋒：段落、連線和討論點也在裡面；沒有判斷和反應
  assert.deepEqual(Object.keys(b).sort(), [
    'candidates',
    'duration',
    'id',
    'labels',
    'links',
    'points',
    'sections',
    'sentences',
    'summary',
    'title',
    'version',
    'videoId',
  ]);
  assert.ok(
    Array.isArray(b.points) &&
      b.points.length > 0 &&
      b.points.every((p: { id: string; title: string; units: string[] }) => p.title && p.units.length >= 1),
  );
  assert.ok(Object.keys(b.links).length > 0);
  assert.ok(!JSON.stringify(b).includes('secret reference'));
  assert.ok(!/hasEvidence|isPromise|onfidence/.test(JSON.stringify(b)));
  const e = indexFile()[0];
  assert.deepEqual(Object.keys(e).sort(), ['candidates', 'duration', 'hash', 'id', 'publishedAt', 'title', 'videoId']);
  assert.equal(e.id, id);
  assert.deepEqual(
    e.candidates,
    cs.map((c) => c.name),
  );
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'current');
});

test('the newest published analysis is first in the index', async () => {
  const a = await newRun('先發佈的');
  const b = await newRun('後發佈的');
  await api('POST', `/api/runs/${a}/publish`);
  await api('POST', `/api/runs/${b}/publish`);
  const ids = indexFile().map((e: { id: string }) => e.id);
  assert.ok(ids.indexOf(b) < ids.indexOf(a));
});

test('a detail correction makes the copy "changed" and reaches the bundle', async () => {
  const id = await newRun('細節會被修正的');
  await api('POST', `/api/runs/${id}/publish`);
  const a = (await api('GET', `/api/runs/${id}`)).body.analysis;
  const sid = a.labels.find(([, l]: [string, { function: string }]) => l.function === 'attack')?.[0] ?? a.labels[0][0];
  assert.equal(
    (
      await api('PUT', `/api/runs/${id}/overrides`, {
        edits: { [sid]: { defenseType: 'apology', topic: 'character' } },
      })
    ).status,
    200,
  );
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'changed');
  await api('POST', `/api/runs/${id}/publish`);
  assert.deepEqual(
    [bundleFile(id).labels[sid].defenseType, bundleFile(id).labels[sid].topic],
    ['apology', 'character'],
  );
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'current');
});

test('a category correction makes the copy "changed"; publishing again replaces the bundle and keeps the first date; unpublish removes both', async () => {
  const id = await newRun('會被修正的');
  await api('POST', `/api/runs/${id}/publish`);
  const first = indexFile().find((e: { id: string }) => e.id === id);
  const a = (await api('GET', `/api/runs/${id}`)).body.analysis;
  const [sid, label] = a.labels.find(([, l]: [string, { function: string }]) => l.function !== 'other');
  const to = label.function === 'attack' ? 'acclaim' : 'attack';
  assert.equal((await api('PUT', `/api/runs/${id}/overrides`, { overrides: [[sid, to]] })).status, 200);
  const st = await api('GET', `/api/runs/${id}/publish`);
  assert.equal(st.body.state, 'changed');
  assert.equal(st.body.publishedAt, first.publishedAt);
  await new Promise((r) => setTimeout(r, 20));
  await api('POST', `/api/runs/${id}/publish`);
  assert.equal(bundleFile(id).labels[sid].function, to); // 手動修正過的類別
  const again = indexFile().find((e: { id: string }) => e.id === id);
  assert.equal(again.publishedAt, first.publishedAt);
  assert.notEqual(again.hash, first.hash);
  assert.equal(indexFile().filter((e: { id: string }) => e.id === id).length, 1);
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'current');

  assert.equal((await api('DELETE', `/api/runs/${id}/publish`)).body.state, 'none');
  assert.equal(existsSync(path.join(examples, `${id}.json`)), false);
  assert.ok(!indexFile().some((e: { id: string }) => e.id === id));
  assert.equal((await api('GET', `/api/runs/${id}/publish`)).body.state, 'none');
  assert.equal((await api('DELETE', `/api/runs/${id}/publish`)).status, 200); // 沒發佈過也沒關係
});

test('the policy summary is in the bundle when it exists', async () => {
  const id = await newRun('有摘要');
  const summary = {
    model: 'x',
    at: 't',
    candidates: cs.map((c) => ({
      id: c.id,
      inputIds: [],
      directions: [{ title: '交通', ideas: [{ text: '興建捷運', sentenceIds: [] }] }],
    })),
  };
  writeFileSync(path.join(dataDir, 'runs', id, 'summary.json'), JSON.stringify(summary));
  const run = JSON.parse(readFileSync(path.join(dataDir, 'runs', id, 'run.json'), 'utf8'));
  run.stages.summary = { status: 'done' };
  writeFileSync(path.join(dataDir, 'runs', id, 'run.json'), JSON.stringify(run));
  await api('POST', `/api/runs/${id}/publish`);
  const b = bundleFile(id);
  assert.equal(b.summary.candidates.length, 3);
  assert.ok(!JSON.stringify(b.summary).includes('"model"'));
});

test('without EXAMPLES_DIR the files go to examples/ in the folder where the app runs', async () => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'debate-publish-cwd-'));
  const other = await startApp({ DATA_DIR: dataDir, EXAMPLES_DIR: undefined, MOCK: '1' }, { cwd });
  try {
    const id = Object.keys(Object.fromEntries(indexFile().map((e: { id: string }) => [e.id, 1])))[0];
    const res = await fetch(`${other.url}/api/runs/${id}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(res.status, 200, await res.clone().text());
    assert.ok(existsSync(path.join(cwd, 'examples', `${id}.json`)));
    assert.ok(existsSync(path.join(cwd, 'examples', 'index.json')));
  } finally {
    await other.stop();
  }
});

test('a bundle that fails to write leaves the old file and the index as they were', async () => {
  const id = await newRun('寫到一半失敗');
  await api('POST', `/api/runs/${id}/publish`);
  const beforeBundle = readFileSync(path.join(examples, `${id}.json`), 'utf8');
  const beforeIndex = readFileSync(path.join(examples, 'index.json'), 'utf8');
  process.env.DATA_DIR = dataDir;
  process.env.EXAMPLES_DIR = examples;
  const pub = await import('#lib/server/publish-store.ts');
  const real = pub.deps.write;
  pub.deps.write = async (file) => {
    if (file.endsWith(`${id}.json`)) throw new Error('disk full');
    return real(file, {});
  };
  try {
    await assert.rejects(pub.publish(id), /disk full/);
  } finally {
    pub.deps.write = real;
  }
  assert.equal(readFileSync(path.join(examples, `${id}.json`), 'utf8'), beforeBundle);
  assert.equal(readFileSync(path.join(examples, 'index.json'), 'utf8'), beforeIndex);
});

test('DELETE /api/runs/:id unpublishes a published run and removes it; bad id 400, unknown id 404', async () => {
  const id = await newRun('要刪掉的');
  await api('POST', `/api/runs/${id}/publish`);
  assert.equal((await api('GET', '/api/runs')).body.runs.find((r: { id: string }) => r.id === id).published, true);
  const r = await api('DELETE', `/api/runs/${id}`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { deleted: true });
  assert.equal((await api('GET', `/api/runs/${id}`)).status, 404);
  assert.equal(existsSync(path.join(dataDir, 'runs', id)), false);
  assert.equal(existsSync(path.join(examples, `${id}.json`)), false);
  assert.ok(!indexFile().some((e: { id: string }) => e.id === id));
  assert.ok(!(await api('GET', '/api/runs')).body.runs.some((x: { id: string }) => x.id === id));
  assert.equal((await api('DELETE', '/api/runs/not-a-uuid')).status, 400);
  assert.equal((await api('DELETE', `/api/runs/${id}`)).status, 404);
});

test('deleting a run while its analysis runs stops the job quietly and the folder stays gone', async () => {
  const id = await newRun('分析中刪掉', { analyse: false });
  await splitUnitsOver(app.url, id);
  const logBefore = app.log().length;
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 202);
  assert.equal((await api('DELETE', `/api/runs/${id}`)).status, 200);
  await new Promise((r) => setTimeout(r, 1500)); // 被停下的工作有時間結束、試著寫入
  assert.equal(existsSync(path.join(dataDir, 'runs', id)), false);
  assert.equal((await api('GET', `/api/runs/${id}`)).status, 404);
  assert.doesNotMatch(app.log().slice(logBefore), /Error|已經刪除/);
});
