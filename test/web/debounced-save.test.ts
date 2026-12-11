// 延後的存檔：只送最後一次、flush 馬上送、cancel 之後不送、「已儲存」只給最後一次、計時器送失敗回報 onError
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DebouncedSave } from '#lib/web/debounced-save.svelte.ts';

let sent: [string, number][];
let fail: boolean;
let events: string[];
let save: DebouncedSave<number>;
beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  fail = false;
  events = [];
  save = new DebouncedSave<number>({
    delay: 500,
    send: async (runId, body) => {
      if (fail) throw new Error('壞了');
      sent.push([runId, body]);
    },
    onSent: (latest, flushed) => void events.push(`sent ${latest} ${flushed}`),
    onError: (e) => void events.push(`error ${e.message}`),
  });
});
afterEach(() => vi.useRealTimers());

test('only the last body is sent, after the delay since the last change', async () => {
  save.schedule('r1', 1);
  await vi.advanceTimersByTimeAsync(400);
  save.schedule('r1', 2);
  await vi.advanceTimersByTimeAsync(400);
  expect(sent).toEqual([]);
  expect(save.pending).toBe(true);
  await vi.advanceTimersByTimeAsync(100);
  expect(sent).toEqual([['r1', 2]]);
  expect(events).toEqual(['sent true false']);
  expect(save.pending).toBe(false);
});

test('flush sends now and the timer sends nothing more; flush with nothing waiting does nothing', async () => {
  save.schedule('r1', 1);
  await save.flush();
  await vi.advanceTimersByTimeAsync(1000);
  expect(sent).toEqual([['r1', 1]]);
  expect(events).toEqual(['sent true true']);
  await save.flush();
  expect(sent.length).toBe(1);
});

test('cancel drops the waiting body', async () => {
  save.schedule('r1', 1);
  save.cancel();
  await vi.advanceTimersByTimeAsync(1000);
  await save.flush();
  expect(sent).toEqual([]);
  expect(save.pending).toBe(false);
});

test('a timer send that fails is reported; a flush that fails throws', async () => {
  fail = true;
  save.schedule('r1', 1);
  await vi.advanceTimersByTimeAsync(500);
  expect(events).toEqual(['error 壞了']);
  save.schedule('r1', 2);
  await expect(save.flush()).rejects.toThrow('壞了');
});

test('a save scheduled while an earlier one is being sent makes the earlier one not the latest', async () => {
  let release!: () => void;
  save = new DebouncedSave<number>({
    delay: 500,
    send: (_r, b) => (b === 1 ? new Promise<void>((r) => (release = r)) : Promise.resolve()),
    onSent: (latest) => void events.push(`sent ${latest}`),
  });
  save.schedule('r1', 1);
  await vi.advanceTimersByTimeAsync(500);
  save.schedule('r1', 2);
  release();
  await vi.advanceTimersByTimeAsync(0);
  expect(events).toEqual(['sent false']);
  await vi.advanceTimersByTimeAsync(500);
  expect(events).toEqual(['sent false', 'sent true']);
});
