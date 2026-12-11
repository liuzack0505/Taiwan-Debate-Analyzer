// 用法：node scripts/repro-run-write-contention.mjs [--writes 200] [--readers 4] [--external] [--pause ms]
import { fork } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => (process.argv.includes(`--${n}`) ? Number(process.argv[process.argv.indexOf(`--${n}`) + 1]) : d);

if (process.argv[2] === '--child') {
  const [file, pauseArg] = process.argv.slice(3);
  const pause = Number(pauseArg) || 0;
  let reads = 0;
  let bad = 0;
  process.on('message', async (m) => {
    if (m !== 'stop') return;
    process.send({ reads, bad });
    process.exit(0);
  });
  for (;;) {
    try {
      JSON.parse(await readFile(file, 'utf8'));
      reads++;
    } catch (e) {
      if (e.code !== 'ENOENT') bad++;
    }
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
}

const writes = arg('writes', 200);
const readerCount = arg('readers', 4);
const external = process.argv.includes('--external');
const pause = arg('pause', 0);
process.env.DATA_DIR = await mkdtemp(path.join(tmpdir(), 'debate-repro-'));
const { createRun, completeStage } = await import('#lib/server/runs.ts');
const run = await createRun({ source: { kind: 'sample' } });
const file = path.join(process.env.DATA_DIR, 'runs', run.id, 'analysis.json');
const payload = (n) => ({
  n,
  labels: Array.from({ length: 6000 }, (_, i) => ({ id: `s${i}`, text: '政見發表會逐句分析'.repeat(8) })),
}); // 約 1 MB

await completeStage(run.id, 'analysis', payload(-1));
let stop = false;
const stats = { writes: 0, errors: {}, readsOk: 0, readsBad: 0 };
const children = [];
const loops = [];
for (let i = 0; i < readerCount; i++) {
  if (external) {
    children.push(fork(fileURLToPath(import.meta.url), ['--child', file, String(pause)]));
  } else {
    loops.push(
      (async () => {
        while (!stop) {
          try {
            JSON.parse(await readFile(file, 'utf8'));
            stats.readsOk++;
          } catch (e) {
            if (e.code !== 'ENOENT') stats.readsBad++;
          }
          if (pause) await new Promise((r) => setTimeout(r, pause));
        }
      })(),
    );
  }
}
for (let i = 0; i < writes; i++) {
  try {
    await completeStage(run.id, 'analysis', payload(i));
    stats.writes++;
  } catch (e) {
    stats.errors[e.code || e.message] = (stats.errors[e.code || e.message] || 0) + 1;
  }
}
stop = true;
await Promise.all(loops);
for (const c of children) {
  await new Promise((resolve) => {
    c.once('message', (m) => {
      stats.readsOk += m.reads;
      stats.readsBad += m.bad;
      resolve();
    });
    c.send('stop');
  });
}
console.log(
  JSON.stringify({
    platform: process.platform,
    mode: external ? 'external-reader' : 'own-reader',
    readers: readerCount,
    pause,
    attempted: writes,
    ...stats,
  }),
);
await rm(process.env.DATA_DIR, { recursive: true, force: true });
process.exit(stats.writes === writes && stats.readsBad === 0 ? 0 : 1);
