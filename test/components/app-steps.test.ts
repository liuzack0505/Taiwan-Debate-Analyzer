// 現在看哪一步：網址的 ?step= 或使用者點的優先，沒有就看第一個還沒做完的；步驟寫進網址
import { expect, test, vi } from 'vitest';

const goto = vi.fn(async () => {});
vi.mock('$app/navigation', () => ({ goto }));

const { AppState } = await import('../../src/lib/client/app.svelte.ts');

const stages = (s: Record<string, string>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { status: v }]));
function open(st: Record<string, string>, pick: Parameters<InstanceType<typeof AppState>['setStep']>[0] | null = null) {
  const app = new AppState();
  app.runs = [{ id: 'r1', stages: stages(st) }];
  app.runId = 'r1';
  app.view = 'run';
  app.stepPick = pick;
  return app;
}
const done = (...k: string[]) => Object.fromEntries(k.map((x) => [x, 'done']));

test('no ?step=: the first step that is not done', () => {
  expect(open({ ...done('transcript'), speakers: 'pending' }).step).toBe('speakers');
  expect(open(done('transcript', 'speakers')).step).toBe('units');
  expect(open({ ...done('transcript', 'speakers', 'units'), analysis: 'failed' }).step).toBe('analysis');
});

test('no ?step=, analysis done and summary pending: the summary step; all done: still the last step (the summary)', () => {
  expect(open(done('transcript', 'speakers', 'units', 'analysis')).step).toBe('summary');
  expect(open(done('transcript', 'speakers', 'units', 'analysis', 'summary')).step).toBe('summary');
});

test('a chosen step wins over the default', () => {
  expect(open(done('transcript', 'speakers', 'units', 'analysis', 'summary'), 'speakers').step).toBe('speakers');
});

test('the new analysis page is always step 1, and the home page has no open step', () => {
  const app = new AppState();
  app.view = 'new';
  expect(app.step).toBe('source');
  expect(app.steps.find((s) => s.open)?.id).toBe('source');
});

test('setStep writes ?step= to the address and keeps the run open', async () => {
  goto.mockClear();
  const app = open(done('transcript', 'speakers', 'units', 'analysis', 'summary'));
  await app.setStep('speakers');
  expect(goto).toHaveBeenCalledWith('?step=speakers', { reset: false });
  expect(app.step).toBe('speakers');
  expect(app.runId).toBe('r1');
});

// ---- 重做前的確認 ----
function redoApp(st: Record<string, string>) {
  const app = open(st);
  const calls: string[] = [];
  // 只替換真正會呼叫伺服器的動作
  app.transcribe = async () => void calls.push('transcribe');
  app.runSplit = async () => void calls.push('split');
  app.startAnalysis = async (m: string) => void calls.push(`analysis:${m}`);
  app.startSummary = async (m: string) => void calls.push(`summary:${m}`);
  return { app, calls };
}
const all = done('transcript', 'speakers', 'units', 'analysis', 'summary');

test('redo of the analysis with the summary done asks first and starts only after the user confirms', () => {
  const { app, calls } = redoApp(all);
  app.askRedo('analysis');
  expect(app.redoAsk?.text).toContain('政見摘要');
  expect(calls).toEqual([]);
  app.confirmRedo();
  expect(calls).toEqual(['analysis:restart']);
  expect(app.redoAsk).toBeNull();
});

test('cancelling a redo starts nothing', () => {
  const { app, calls } = redoApp(all);
  app.askRedo('analysis');
  app.cancelRedo();
  expect(app.redoAsk).toBeNull();
  expect(calls).toEqual([]);
});

test('redo of the summary starts at once with no question', () => {
  const { app, calls } = redoApp(all);
  app.askRedo('summary');
  expect(app.redoAsk).toBeNull();
  expect(calls).toEqual(['summary:restart']);
});

test('redo of the video source always asks, and says the audio is sent again', () => {
  const { app, calls } = redoApp(done('transcript'));
  app.askRedo('source');
  expect(app.redoAsk?.text).toContain('音訊會再送一次');
  expect(calls).toEqual([]);
  app.confirmRedo();
  expect(calls).toEqual(['transcribe']);
});

test('redo of speaker segmentation asks even when nothing is later, and says the marks are dropped', () => {
  const { app, calls } = redoApp(done('transcript', 'speakers'));
  app.askRedo('speakers');
  expect(app.redoAsk?.text).toContain('候選人和換人點會被丟掉');
  expect(app.redoAsk?.text).not.toContain('作廢');
  app.confirmRedo();
  expect(calls).toEqual(['split']);
});

test('redo of the analysis with nothing later done starts at once', () => {
  const { app, calls } = redoApp(done('transcript', 'speakers', 'analysis'));
  app.askRedo('analysis');
  expect(app.redoAsk).toBeNull();
  expect(calls).toEqual(['analysis:restart']);
});
