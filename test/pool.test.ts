// 工作池（src/lib/server/pool.ts）：同時幾件、先送一件、一件失敗就停掉其他的並等它們結束、外面取消
import { expect, test } from 'vitest';
import { pool } from '../src/lib/server/pool.ts';

const tick = () => new Promise((r) => setTimeout(r, 1));
/** 一件工作：等 signal 中止才結束（記下被中止），或等 ms 毫秒 */
const wait = (ms: number, signal: AbortSignal, log: string[], name: string) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      log.push(`abort ${name}`);
      reject(new Error('aborted'));
    });
  });

test('results keep the order of the items, and no more than concurrency run at once', async () => {
  let running = 0;
  let most = 0;
  const out = await pool([5, 1, 3, 2, 4], { concurrency: 2 }, async (n) => {
    most = Math.max(most, ++running);
    await new Promise((r) => setTimeout(r, n));
    running--;
    return n * 10;
  });
  expect(out).toEqual([50, 10, 30, 20, 40]);
  expect(most).toBe(2);
});

test('warmFirst: the first item finishes before any other starts', async () => {
  const log: string[] = [];
  await pool(['a', 'b', 'c'], { concurrency: 3, warmFirst: true }, async (x) => {
    log.push(`start ${x}`);
    await tick();
    log.push(`end ${x}`);
  });
  expect(log.slice(0, 2)).toEqual(['start a', 'end a']);
});

test('one failure stops the others: running items are aborted, no new item starts, and the first error is thrown after all have ended', async () => {
  const log: string[] = [];
  const started: string[] = [];
  const run = pool(['bad', 'slow1', 'slow2', 'later'], { concurrency: 3 }, async (x, signal) => {
    started.push(x);
    if (x === 'bad') {
      await tick();
      log.push('fail');
      throw new Error('broken');
    }
    await wait(1000, signal, log, x);
  });
  await expect(run).rejects.toThrow('broken');
  expect(started).toEqual(['bad', 'slow1', 'slow2']);
  expect(log).toEqual(['fail', 'abort slow1', 'abort slow2']);
});

test('a warm first item that fails: nothing else starts', async () => {
  const started: number[] = [];
  await expect(
    pool([1, 2, 3], { concurrency: 2, warmFirst: true }, async (n) => {
      started.push(n);
      throw new Error('no');
    })
  ).rejects.toThrow('no');
  expect(started).toEqual([1]);
});

test('cancelled from outside: running items are aborted, nothing new starts, the abort is thrown', async () => {
  const ac = new AbortController();
  const log: string[] = [];
  const started: number[] = [];
  const run = pool([1, 2, 3, 4], { concurrency: 2, signal: ac.signal }, async (n, signal) => {
    started.push(n);
    await wait(1000, signal, log, String(n));
  });
  await tick();
  ac.abort();
  await expect(run).rejects.toThrow();
  expect(started).toEqual([1, 2]);
  expect(log).toEqual(['abort 1', 'abort 2']);
});
