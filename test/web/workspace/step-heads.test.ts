// 每一步最上面都一樣：影片標題、步驟名稱、一張卡片放說明和這一步所有的按鈕（開始／取消／下一步／重新…）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.stubGlobal(
  'fetch',
  vi.fn(() => Promise.reject(new Error('no network'))),
);

const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { default: SourceStep } = await import('#lib/web/workspace/source/components/SourceStep.svelte');
const { default: SpeakersStep } = await import('#lib/web/workspace/speakers/components/SpeakersStep.svelte');
const { default: UnitsStep } = await import('#lib/web/workspace/units/UnitsStep.svelte');
const { default: AnalysisPanel } = await import('#lib/web/workspace/analysis/components/AnalysisPanel.svelte');
const { default: SummaryStep } = await import('#lib/web/workspace/summary/SummaryStep.svelte');
const { splitTurns } = await import('#lib/rule/turns.ts');

const candidates = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const cues = Array.from({ length: 12 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: `這是第${i}句比較長的發言內容。`,
}));
const speakers = cues.map((_, i) => (i < 4 ? 'mod' : i < 8 ? 'c1' : 'c2'));
const TITLE = '2026 市長辯論會';

let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  app.jobs.analysis.running = app.jobs.summary.running = app.jobs.units.running = app.assignment.suggesting = false;
  app.results.labels.clear();
  app.results.partial = false;
  app.results.summary = null;
  app.unitsFile = null;
  app.redoAsk = null;
});
afterEach(() => {
  if (c) unmount(c);
  c = null;
  target.remove();
});

function openRun(stages: Record<string, string>) {
  app.view = 'run';
  app.runId = 'r1';
  app.catalog.runs = [
    {
      id: 'r1',
      source: { kind: 'youtube', title: TITLE, url: 'https://youtu.be/x' },
      stages: Object.fromEntries(Object.entries(stages).map(([k, v]) => [k, { status: v }])),
    },
  ] as never;
  app.source = { kind: 'youtube', title: TITLE, via: 'cloud' } as never;
  app.assignment.candidates = candidates;
  app.assignment.rawCues = app.assignment.cues = cues;
  app.assignment.speakers = speakers;
  app.assignment.turnMarks = [
    { cue: 4, speaker: 'c1' },
    { cue: 8, speaker: 'c2' },
  ];
  app.showSteps = true;
  app.assignment.split = { state: 'ok', error: '' };
  // 打開一筆時，正在跑的步驟有人看著（app.openRun 會 watch）：這裡直接標成進行中
  for (const [stage, job] of Object.entries(app.jobs)) job.running = stages[stage] === 'running';
  flushSync();
}
const all = (st: string) => ({
  transcript: 'done',
  speakers: 'done',
  units: 'done',
  analysis: 'done',
  summary: 'done',
  ...JSON.parse(st),
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function show(Comp: any) {
  if (c) unmount(c);
  c = mount(Comp, { target, context: appContext(app) });
  flushSync();
}
// 卡片裡的按鈕（依畫面順序）；卡片外面不能有這一步的動作按鈕
const buttons = () =>
  [...target.querySelectorAll('.step-card .actions button:not([hidden])')].map((b) => b.textContent!.trim());
function head(name: string) {
  const crumb = target.querySelector('.step-head .crumb')!;
  const h1 = target.querySelector('.step-head h1')!;
  const card = target.querySelector('.step-card')!;
  expect(crumb.textContent).toContain(TITLE);
  expect(h1.textContent).toBe(name);
  // 順序：標題 → 步驟名稱 → 卡片
  expect(crumb.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(h1.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}
const units = (k: number[]) => ({
  model: 'm',
  turns: splitTurns(cues, speakers as never)
    .filter((_, i) => k.includes(i))
    .map((t) => ({ speaker: t.speaker, from: t.cues[0], to: t.cues.at(-1)!, starts: [t.cues[0]] })),
});

test('step 1: title, step name, the transcription line, and 下一步 / 重新轉錄 when done; 取消 while it runs; 開始轉錄 when it failed', () => {
  openRun(all('{"units":"pending","analysis":"pending","summary":"pending"}'));
  show(SourceStep);
  head('影片來源');
  expect(target.querySelector('.step-card #source-meta')!.textContent).toMatch(
    /12 段，長 1:00。重新轉錄約 US\$0\.01 以下。/,
  );
  expect(buttons()).toEqual(['下一步', '重新轉錄']);
  openRun({ transcript: 'running', speakers: 'pending', units: 'pending', analysis: 'pending', summary: 'pending' });
  expect(buttons()).toEqual(['取消']);
  openRun({ transcript: 'failed', speakers: 'pending', units: 'pending', analysis: 'pending', summary: 'pending' });
  expect(buttons()).toEqual(['開始轉錄']);
});

test('step 2: only the speaker line is in the card (no classification estimate, no model note), no footer; 下一步 / 重新建議 when done, 取消 while the model runs, 開始建議 when not done', () => {
  openRun(all('{"units":"pending","analysis":"pending","summary":"pending"}'));
  show(SpeakersStep);
  head('講者與段落');
  expect(target.querySelector('.step-card #speakers-info')!.textContent).toContain(
    '2 個換人點、3 輪發言。重新建議粗估約',
  );
  expect(target.querySelector('#analyze-info')).toBeNull();
  expect(target.querySelector('#speakers-note')).toBeNull();
  expect(target.querySelector('.step-foot')).toBeNull();
  expect(buttons()).toEqual(['下一步', '重新建議']);
  app.assignment.suggesting = true;
  flushSync();
  expect(buttons()).toEqual(['取消']);
  app.assignment.suggesting = false;
  app.assignment.split = { state: 'idle', error: '' };
  flushSync();
  expect(buttons()).toEqual(['開始建議']);
});

test('step 3: 開始切分 before any unit; 切分變動的 N 輪 and 全部重新切分 when some turns changed; 下一步 and 全部重新切分 when all are cut; 取消 while it runs', () => {
  openRun(all('{"units":"pending","analysis":"pending","summary":"pending"}'));
  show(UnitsStep);
  head('切分單位');
  expect(buttons()).toEqual(['開始切分']);
  expect(target.querySelector('.step-card #units-estimate')!.textContent).toMatch(/^開始切分粗估約/);
  app.unitsFile = units([0]) as never;
  flushSync();
  expect(buttons()).toEqual(['切分變動的 2 輪', '全部重新切分']);
  openRun(all('{"analysis":"pending","summary":"pending"}'));
  app.unitsFile = units([0, 1, 2]) as never;
  flushSync();
  expect(target.querySelector('#units-count')!.textContent).toContain('共 3 輪發言：已切 3 個單位');
  expect(buttons()).toEqual(['下一步', '全部重新切分']);
  app.jobs.units.running = true;
  flushSync();
  expect(buttons()).toEqual(['取消']);
});

test('step 4: 開始分析 before; 取消 while it runs; 開始分析 and 重新分析 after an interruption; 下一步, 重新分析 and the downloads when done', () => {
  openRun(all('{"analysis":"pending","summary":"pending"}'));
  app.unitsFile = units([0, 1, 2]) as never;
  show(AnalysisPanel);
  head('逐句分類');
  expect(buttons()).toEqual(['開始分析']);
  expect(target.querySelector('#analyze-info')!.textContent).toMatch(/不分析。開始分析粗估約/);
  expect(target.querySelector('#analyze-info')!.textContent).not.toContain('找交鋒'); // 沒有模型：用模擬，不花錢
  app.config = { ...(app.config ?? {}), exchanges: { model: 'anthropic/claude-haiku-5.5' } };
  flushSync();
  expect(target.querySelector('#analyze-info')!.textContent).toMatch(/。找交鋒粗估約 [\d.]+ 萬 token，約 US\$[\d.]+/);
  app.config = { ...app.config, exchanges: { model: null } };
  app.jobs.analysis.running = true;
  flushSync();
  expect(buttons()).toEqual(['取消']);
  app.jobs.analysis.running = false;
  openRun(all('{"analysis":"failed","summary":"pending"}'));
  app.unitsFile = units([0, 1, 2]) as never;
  app.results.partial = true;
  app.results.labels.set('s1', { function: 'acclaim' } as never);
  flushSync();
  expect(buttons()).toEqual(['開始分析', '重新分析', '下載 CSV', '下載 JSON']);
  openRun(all('{"summary":"pending"}'));
  app.unitsFile = units([0, 1, 2]) as never;
  app.results.partial = false;
  flushSync();
  expect(buttons().slice(0, 4)).toEqual(['下一步', '重新分析', '下載 CSV', '下載 JSON']);
  expect(target.querySelector('#analyze-info')!.textContent).toMatch(/不分析。重新分析粗估約/);
});

test('step 4: the card counts the units the analysis will classify, not the sentences', () => {
  openRun(all('{"analysis":"pending","summary":"pending"}'));
  app.unitsFile = units([0, 1, 2]) as never; // 每一輪一個單位：甲、乙各一個（8 句）
  show(AnalysisPanel);
  expect(target.querySelector('#analyze-info')!.textContent).toContain('候選人發言共 2 句');
  expect(app.analysisExpected()).toBe(2);
});

test('step 4: 只重做交鋒分析 with its estimate when every unit has a label; hidden while a job runs; no notice when the sections change', () => {
  openRun(all('{}'));
  app.unitsFile = units([0, 1, 2]) as never;
  app.results.sentences = app.unitPlan.units;
  for (const s of app.results.sentences)
    if (s.speaker.startsWith('c'))
      app.results.labels.set(s.id, { id: s.id, function: 'acclaim', functionConfidence: 0.9 } as never);
  app.assignment.sections = null;
  show(AnalysisPanel);
  expect(buttons().slice(0, 3)).toEqual(['下一步', '重新分析', '只重做交鋒分析']);
  expect(target.querySelector('#redo-exchanges-info')).toBeNull(); // 沒有交鋒模型：只重做交鋒不送任何請求，沒有粗估
  expect(target.querySelector('#replies-stale')).toBeNull();
  app.config = { ...(app.config ?? {}), exchanges: { model: 'anthropic/claude-haiku-5.5' } };
  flushSync();
  expect(target.querySelector('#redo-exchanges-info')!.textContent).toMatch(
    /^只重做交鋒分析粗估約 [\d.]+ 萬 token，約 US\$[\d.]+( 以下)?。$/,
  );
  app.config = { ...app.config, exchanges: { model: null } };
  // 段落改了：交鋒不看段落，沒有過時的說明
  app.assignment.sections = [{ from: 4, to: 7, kind: 'cross' }];
  flushSync();
  expect(target.querySelector('#replies-stale')).toBeNull();
  // 找交鋒有一輪沒通過檢查：說是哪一輪、誰、幾個單位，和可以再試一次
  expect(target.querySelector('#exchange-failed')).toBeNull();
  app.results.meta = {
    mode: 'mock',
    tokens: 0,
    exchangeModel: null,
    modelCost: 0,
    exchangeFailed: [
      { turn: 39, speaker: app.results.sentences.find((x) => x.speaker.startsWith('c'))!.speaker, units: ['s5', 's6'] },
    ],
  };
  flushSync();
  expect(target.querySelector('#exchange-failed')!.textContent).toMatch(
    /^有 1 輪的交鋒沒有找完整（第 39 輪，.+，2 個單位）：.*這些單位不在任何交鋒裡。可以按「只重做交鋒分析」再試一次。$/,
  );
  app.jobs.analysis.running = true;
  flushSync();
  expect(buttons()).toEqual(['取消']);
  expect(target.querySelector('#exchange-failed')).toBeNull();
  app.jobs.analysis.running = false;
  app.results.meta = null;
  // 回應的階段被取消（分類都做完了）：說回應分析中斷
  openRun(all('{"analysis":"failed","summary":"done"}'));
  app.results.partial = true;
  flushSync();
  expect(target.querySelector('#analysis-interrupted')!.textContent).toContain('回應分析中斷');
  expect(buttons().slice(0, 3)).toEqual(['開始分析', '重新分析', '只重做交鋒分析']);
  app.results.sentences = [];
  app.assignment.sections = null;
});

test('step 5: 產生結論 before; 取消 while it runs; 重新產生 when done; 產生結論 (only the missing) and 重新產生 after a failure', () => {
  openRun(all('{"summary":"pending"}'));
  show(SummaryStep);
  head('政見摘要');
  expect(target.querySelector('#summary-note')).toBeNull();
  expect(buttons()).toEqual(['產生結論']);
  expect(target.querySelector('#summary-info')!.textContent).toContain('產生結論粗估約');
  app.jobs.summary.running = true;
  flushSync();
  expect(buttons()).toEqual(['取消']);
  app.jobs.summary.running = false;
  app.results.summary = { model: 'm', at: '', candidates: [{ id: 'c1', inputIds: [], directions: [] }] } as never;
  openRun(all('{}'));
  expect(buttons()).toEqual(['重新產生']);
  expect(target.querySelector('#summary-info')!.textContent).toContain('重新產生粗估約');
  openRun(all('{"summary":"failed"}'));
  expect(buttons()).toEqual(['產生結論', '重新產生']);
});

test('the redo confirmation is shown in the step card', () => {
  openRun(all('{}'));
  show(UnitsStep);
  app.redoAsk = { step: 'units', text: '後面已完成的步驟會作廢，要繼續嗎？' };
  flushSync();
  expect(target.querySelector('.step-card #redo-ask')!.textContent).toContain('作廢');
});
