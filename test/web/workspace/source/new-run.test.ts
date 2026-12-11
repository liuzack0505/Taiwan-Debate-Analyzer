// 新分析頁的表單：同一個網址不重找、換網址就丟掉找到的候選人、送出的候選人格式、
// 開始轉錄的順序（先顯示轉錄中，讀好清單之後才標重做的那一筆，再換頁）
import { beforeEach, expect, test, vi } from 'vitest';

const goto = vi.fn(async () => {});
vi.mock('$app/navigation', () => ({ goto }));
const { NewRun } = await import('#lib/web/workspace/source/states/new-run.svelte.ts');

let events: string[];
let gen: number;
let form: InstanceType<typeof NewRun>;
beforeEach(() => {
  events = [];
  gen = 0;
  goto.mockClear();
  form = new NewRun({
    api: async (method, url) => {
      events.push(`${method} ${url}`);
      if (url === '/api/candidates') return { title: '辯論會', candidates: [{ name: '甲', number: 1 }], moderator: '' };
      if (url === '/api/transcript') return { runId: 'r9' };
      return {};
    },
    nextGeneration: () => ++gen,
    generation: () => gen,
    reference: () => '對照',
    loadRuns: async () => void events.push('loadRuns'),
    started: () => void events.push('started'),
    transcribing: (id) => void events.push(`transcribing ${id}`),
  });
});

test('start finds the candidates once per address; a new address drops what was found', async () => {
  expect(form.start('https://youtu.be/abc')).toBe(true);
  await vi.waitFor(() => expect(form.finding).toBe(false));
  expect([form.newTitle, form.pre?.rows]).toEqual(['辯論會', [{ name: '甲', number: 1 }]]);
  expect(form.start('https://youtu.be/abc')).toBe(false);
  form.setUrl('https://youtu.be/other');
  expect([form.pre, form.newTitle, form.loadStatus]).toEqual([null, null, '']);
});

test('the candidate rows are sent trimmed, without empty names, with a missing number as null', () => {
  form.pre = {
    url: 'u',
    rows: [
      { name: ' 甲 ', number: '2' },
      { name: '', number: 3 },
      { name: '乙', number: '' },
    ],
    moderator: '',
  };
  expect(form.preCandidates()).toEqual([
    { name: '甲', number: 2 },
    { name: '乙', number: null },
  ]);
});

test('transcribe shows the job running first, marks the redone run after the list is read, then opens the run', async () => {
  await form.transcribe({ url: 'u' });
  expect(events).toEqual(['POST /api/transcript', 'started', 'loadRuns', 'transcribing r9']);
  expect(goto).toHaveBeenCalledWith('/runs/r9');
  expect([form.pre, form.loading]).toEqual([null, false]);
});

test('load needs an address and the found candidates', async () => {
  await form.load();
  expect([form.loadStatus, form.loadError]).toEqual(['請先貼上 YouTube 影片網址', true]);
  form.url = 'https://youtu.be/abc';
  await form.load();
  expect(form.loadStatus).toBe('請先按「找候選人」，確認候選人之後再開始轉錄');
});
