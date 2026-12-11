// 「選擇講者」標籤（說話者辨識建議、但不知道是誰的換人點）和「切分單位」這一步的畫面
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { whoOf } = await import('#lib/web/util.ts');
const { default: Transcript } = await import('#lib/web/workspace/speakers/components/Transcript.svelte');
const { default: UnitsStep } = await import('#lib/web/workspace/units/UnitsStep.svelte');
const { splitTurns } = await import('#lib/rule/turns.ts');

const candidates = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const who = (id: string) => whoOf(candidates, id);
// 12 句：主持人 0–3、甲 4–7、不知道是誰 8–11；每句都夠長，不會被併掉
const cues = Array.from({ length: 12 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: `這是第${i}句比較長的發言內容。`,
}));
const speakers = cues.map((_, i) => (i < 4 ? 'mod' : i < 8 ? 'c1' : 'other'));

let target: HTMLElement;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => target.remove());
const q = <T extends Element = HTMLElement>(s: string) => target.querySelector<T>(s);

test('a turn point that needs a speaker shows "未知講者" and a "選擇講者" button that opens the speaker list; read only shows the tag', () => {
  const picks: number[] = [];
  const marks = [
    { cue: 4, speaker: 'c1' },
    { cue: 8, speaker: 'other', suggested: true, unknown: true },
  ];
  let c = mount(Transcript, {
    target,
    context: appContext(app),
    props: {
      cues,
      speakers,
      turnMarks: marks,
      who,
      editable: true,
      onSeek: () => {},
      onPick: (i: number) => picks.push(i),
    },
  });
  flushSync();
  expect(q('#turn-8 .turn-head strong')!.textContent).toBe('未知講者');
  expect(q('#turn-4 [data-unknown]')).toBeNull();
  q<HTMLButtonElement>('button[data-unknown="8"]')!.click();
  expect(picks).toEqual([8]);
  unmount(c);
  c = mount(Transcript, {
    target,
    context: appContext(app),
    props: { cues, speakers, turnMarks: marks, who, editable: false, onSeek: () => {}, onPick: () => {} },
  });
  flushSync();
  expect(q('button[data-unknown]')).toBeNull();
  expect(q('span[data-unknown="8"]')!.textContent).toBe('選擇講者');
  unmount(c);
});

function openRun(units: unknown, unitStatus = 'pending') {
  app.view = 'run';
  app.runId = 'r1';
  app.catalog.runs = [
    {
      id: 'r1',
      stages: {
        transcript: { status: 'done' },
        speakers: { status: 'done' },
        units: { status: unitStatus },
        analysis: { status: 'pending' },
        summary: { status: 'pending' },
      },
    },
  ] as never;
  app.assignment.candidates = candidates;
  app.assignment.rawCues = app.assignment.cues = cues;
  app.assignment.speakers = speakers.map((s) => (s === 'other' ? 'c2' : s));
  app.assignment.turnMarks = [
    { cue: 4, speaker: 'c1' },
    { cue: 8, speaker: 'c2' },
  ];
  app.showSteps = true;
  app.unitsFile = units as never;
  flushSync();
}

test('the unit step lists every turn; turns without units are marked; units show as rows with no controls', () => {
  openRun(null);
  let c = mount(UnitsStep, { target, context: appContext(app) });
  flushSync();
  expect(q('#units-count')!.textContent).toContain('3 輪還沒切');
  expect(target.querySelectorAll('.u-turn.unsplit')).toHaveLength(3);
  expect(q<HTMLButtonElement>('#start-units')!.disabled).toBe(false);
  unmount(c);
  // 每一輪都切好了：甲的一輪切成兩個單位
  const turns = splitTurns(app.assignment.cues, app.analysisSpeakers());
  const file = {
    model: 'm',
    turns: turns.map((t) => ({
      speaker: t.speaker,
      from: t.cues[0],
      to: t.cues.at(-1)!,
      starts: t.speaker === 'c1' ? [4, 6] : [t.cues[0]],
      fallback: false,
    })),
  };
  openRun(file, 'done');
  c = mount(UnitsStep, { target, context: appContext(app) });
  flushSync();
  expect(target.querySelectorAll('.u-turn.unsplit')).toHaveLength(0);
  q<HTMLButtonElement>('#units-toggle-all')!.click(); // 預設收起來；全部展開才看得到每個單位
  flushSync();
  expect([...target.querySelectorAll('[data-turn="4"] .u-unit')].map((e) => e.getAttribute('data-unit'))).toEqual([
    '4',
    '6',
  ]);
  expect(q('#units-count')!.textContent).toContain('已切 4 個單位');
  // 只有收起／展開的按鈕，沒有改單位的控制項
  expect(
    target.querySelectorAll('#units-list button:not([data-fold]), #units-list select, #units-list input'),
  ).toHaveLength(0);
  expect(q('#to-analysis')).not.toBeNull();
  unmount(c);
});

test('the unit step cannot start while a turn point needs a speaker', () => {
  openRun(null);
  app.assignment.turnMarks = [
    { cue: 4, speaker: 'c1' },
    { cue: 8, speaker: 'other', suggested: true, unknown: true },
  ];
  flushSync();
  const c = mount(UnitsStep, { target, context: appContext(app) });
  flushSync();
  expect(q('#units-unknown')!.textContent).toContain('1 個換人點');
  expect(q<HTMLButtonElement>('#start-units')!.disabled).toBe(true);
  unmount(c);
});

test('each turn is folded to its first unit; its button opens it, and 全部展開 / 全部收起 change every turn', () => {
  const turns = splitTurns(app.assignment.cues, app.analysisSpeakers());
  const file = {
    model: 'm',
    turns: turns.map((t) => ({
      speaker: t.speaker,
      from: t.cues[0],
      to: t.cues.at(-1)!,
      starts: t.speaker === 'c1' ? [4, 5, 6] : [t.cues[0]],
      fallback: false,
    })),
  };
  openRun(file, 'done');
  const c = mount(UnitsStep, { target, context: appContext(app) });
  flushSync();
  const units = (turn: number) =>
    [...target.querySelectorAll(`[data-turn="${turn}"] .u-unit`)].map((e) => e.getAttribute('data-unit'));
  const fold = (turn: number) => q<HTMLButtonElement>(`[data-fold="${turn}"]`)!;
  // 收起來：每一輪只有第一個單位，按鈕說有幾個單位
  expect(target.querySelectorAll('.u-turn.folded')).toHaveLength(3);
  expect(units(4)).toEqual(['4']);
  expect(fold(4).textContent).toBe('展開 3 個單位');
  expect(fold(4).getAttribute('aria-expanded')).toBe('false');
  expect(fold(4).getAttribute('aria-controls')).toBe('units-4');
  expect(q('#units-4')).not.toBeNull();
  expect(q('#units-toggle-all')!.textContent).toBe('全部展開');
  // 展開一輪
  fold(4).click();
  flushSync();
  expect(units(4)).toEqual(['4', '5', '6']);
  expect(fold(4).getAttribute('aria-expanded')).toBe('true');
  expect(fold(4).textContent).toBe('收起');
  expect(units(8)).toEqual(['8']); // 其他輪還是收著
  // 全部展開、全部收起
  q<HTMLButtonElement>('#units-toggle-all')!.click();
  flushSync();
  expect(target.querySelectorAll('.u-turn.folded')).toHaveLength(0);
  expect(q('#units-toggle-all')!.textContent).toBe('全部收起');
  q<HTMLButtonElement>('#units-toggle-all')!.click();
  flushSync();
  expect(target.querySelectorAll('.u-turn.folded')).toHaveLength(3);
  expect(units(4)).toEqual(['4']);
  // 收起和展開不改單位，也不問伺服器（按鈕都在畫面上，切分的按鈕照舊）
  expect(q('#to-analysis')).not.toBeNull();
  unmount(c);
});
