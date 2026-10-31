import assert from 'node:assert/strict';
import { test, vi } from 'vitest';

test('a state object left by an older version of the code gets the missing maps, and keeps what it had', async () => {
  const jobs = new Map([['run-1', { abort: new AbortController() }]]);
  // 舊版程式建立的狀態：還沒有 summaryJobs
  (globalThis as Record<string, unknown>).__debateState = { locks: new Map(), live: new Map(), analysisJobs: jobs, transcriptionJobs: new Map(), metaCache: new Map(), recovered: true };
  vi.resetModules();
  const { state } = await import('../src/lib/server/state.ts');
  assert.ok(state.summaryJobs instanceof Map);
  assert.equal(state.analysisJobs, jobs); // 進行中的工作沒有被換掉
  assert.equal(state.recovered, true);
  assert.equal((globalThis as Record<string, unknown>).__debateState, state);
  // 再載入一次：同一份
  vi.resetModules();
  assert.equal((await import('../src/lib/server/state.ts')).state, state);
  delete (globalThis as Record<string, unknown>).__debateState;
});
