// 探索頁的控制器：換模式（進圖、離開圖）、取消、討論點模式點單位（等一下才移、連點兩下不移、現在的討論點優先）、
// 主張和攻擊的上一句下一句（一個圈）、改了類別之後空的格子、到逐字稿、播影片（不重複播）、跟隨、結論面板的候選人和方向。
// 不用 DOM：畫布和影片換成記下呼叫的假 ExploreIO
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SvelteMap } from 'svelte/reactivity';
import {
  CLICK_WAIT,
  ExploreController,
  PLAY_AGAIN,
  type ExploreIO,
} from '#lib/web/explore/states/explore-controller.svelte.ts';
import { exchangeView, pointChains } from '#lib/rule/exchanges.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { viewOf } from '../../helpers/analysis-view.ts';

const u = (idx: number, speaker: string): Sentence => ({
  id: `s${idx}`,
  idx,
  speaker,
  start: idx * 10,
  end: idx * 10 + 9,
  text: `第${idx}句`,
  cue: idx,
});
const units = [u(0, 'mod'), u(1, 'c1'), u(2, 'c2'), u(3, 'c1'), u(4, 'c2'), u(5, 'c1'), u(6, 'c2')];
const candidates = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const links = new Map<string, UnitLink>([
  ['s2', { replies: [{ unit: 's1', spans: [] }] }],
  ['s4', { replies: [{ unit: 's3', spans: [] }] }],
]);
const points = pointChains(
  [
    { id: 'p1', title: '甲', units: ['s1', 's2'] },
    { id: 'p2', title: '乙', units: ['s2', 's3', 's4'] },
  ],
  exchangeView(units, links),
);
const summary: SummaryFile = {
  model: '',
  at: '',
  candidates: [
    {
      id: 'c1',
      inputIds: [],
      directions: [
        { title: '交通', ideas: [{ text: '捷運', sentenceIds: ['s1', 's3', 's5'] }] },
        { title: '財政', ideas: [] },
      ],
    },
    { id: 'c2', inputIds: [], directions: [{ title: '教育', ideas: [] }] },
  ],
};
// s1、s3 是甲攻擊乙（s2、s4 回應），s5 也是；overrides 可以改類別
const overrides = new SvelteMap<string, string>();
const base: Record<string, string> = {
  s1: 'attack',
  s3: 'attack',
  s5: 'attack',
  s2: 'defense',
  s4: 'defense',
  s6: 'acclaim',
};
const labels = new Map(
  Object.keys(base).map((id) => [
    id,
    { topic: 'policy', target: id === 's1' || id === 's3' || id === 's5' ? 'c2' : 'none', defenseType: 'not_defense' },
  ]),
);
const analysis = viewOf({
  candidates,
  units,
  labels,
  eff: (id) => overrides.get(id) ?? base[id],
  exchanges: exchangeView(units, links),
  points,
  summary,
  videoId: 'vid',
});

let calls: string[];
let seekOk: boolean;
let clock: number;
let ctl: ExploreController;
const io: ExploreIO = {
  move: (to) => void calls.push('unit' in to ? `move ${to.unit}` : `follow ${to.follow}${to.always ? ' always' : ''}`),
  seek: (t) => (calls.push(`seek ${t}`), seekOk),
  pause: () => void calls.push('pause'),
  unpick: () => void calls.push('unpick'),
  hideTip: () => void calls.push('hideTip'),
  hideEdge: () => void calls.push('hideEdge'),
};
const moves = () => calls.filter((c) => c.startsWith('move') || c.startsWith('follow') || c.startsWith('seek'));
beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  seekOk = true;
  clock = 1000;
  overrides.clear();
  ctl = new ExploreController(() => analysis, io, { now: () => clock });
});
afterEach(() => {
  ctl.dispose();
  vi.useRealTimers();
});

test('the chains mode opens the first point in the graph section; the page moves when the graph is measured', () => {
  ctl.setMode('chains');
  expect([ctl.mode, ctl.pointId, ctl.section, ctl.inGraph]).toEqual(['chains', 'p1', 'graph', true]);
  expect(ctl.lit).toEqual(new Set(['s1', 's2']));
  expect(ctl.takePending()).toEqual({ unit: null });
  expect(ctl.takePending()).toBeNull();
  expect(calls).toContain('hideTip');
});

test('leaving the graph goes to the first unit of the point in the transcript; from the transcript the canvas stays', () => {
  ctl.setMode('chains');
  ctl.showPoint('p2');
  ctl.follow = true;
  calls = [];
  ctl.setMode('attacks');
  expect([ctl.section, ctl.inGraph, ctl.follow]).toEqual(['article', false, false]);
  expect(moves()).toEqual(['move s2']);
  calls = [];
  ctl.setMode('composition');
  expect(moves()).toEqual([]);
  ctl.setMode('chains');
  expect(ctl.pointId).toBe('p2'); // 回來還是同一個討論點
});

test('cancel clears the selection and the focus but keeps the point', () => {
  ctl.setMode('chains');
  ctl.showPoint('p2', 's3');
  ctl.focusId = 's3';
  ctl.cancel();
  expect([ctl.pointId, ctl.focusId, ctl.graphFocus, ctl.selected]).toEqual(['p2', null, null, null]);
  expect(calls).toEqual(expect.arrayContaining(['unpick', 'hideEdge']));
});

test('a click in the chains mode waits, then opens the current point when it holds the unit, else the first that does', () => {
  ctl.setMode('chains');
  ctl.showPoint('p2');
  ctl.clickUnit('s2'); // p1 和 p2 都有它：留在 p2
  expect(ctl.focusId).toBe('s2');
  vi.advanceTimersByTime(CLICK_WAIT - 1);
  expect(ctl.graphFocus).toBeNull();
  vi.advanceTimersByTime(1);
  expect([ctl.pointId, ctl.graphFocus, ctl.focusId]).toEqual(['p2', 's2', null]);
  ctl.clickUnit('s1'); // 只有 p1 有它
  vi.advanceTimersByTime(CLICK_WAIT);
  expect([ctl.pointId, ctl.graphFocus]).toEqual(['p1', 's1']);
  ctl.clickUnit('s6'); // 不在任何討論點：只標成焦點
  vi.advanceTimersByTime(CLICK_WAIT);
  expect([ctl.pointId, ctl.focusId]).toEqual(['p1', 's6']);
});

test('a double click plays the unit and cancels the move to the graph', () => {
  ctl.setMode('chains');
  ctl.showPoint('p2');
  ctl.clickUnit('s1');
  ctl.play('s1');
  vi.advanceTimersByTime(CLICK_WAIT * 2);
  expect(ctl.pointId).toBe('p2');
  expect(moves()).toEqual(['seek 10']);
});

test('in the other modes only a lit unit can be focused by a click', () => {
  ctl.setMode('attacks');
  ctl.selectCell('c1', 'c2');
  ctl.clickUnit('s6');
  expect(ctl.focusId).toBe('s1');
  ctl.clickUnit('s2');
  expect(ctl.focusId).toBe('s2');
});

test('an idea marks its units and goes to the first; its steps wrap around; the same idea again cancels', () => {
  ctl.setMode('conclusion');
  ctl.selectIdea('c1|0|0');
  expect([ctl.focusId, ctl.ideaAt]).toEqual(['s1', 0]);
  expect(ctl.ideaUnits.map((x) => x.id)).toEqual(['s1', 's3', 's5']);
  ctl.stepIdea(-1);
  expect([ctl.focusId, ctl.ideaAt]).toEqual(['s5', 2]);
  ctl.stepIdea(1);
  expect(ctl.focusId).toBe('s1');
  expect(moves()).toEqual(['move s1', 'move s5', 'move s1']);
  ctl.selectIdea('c1|0|0');
  expect(ctl.selected).toBeNull();
});

test('an attack cell shows one attack at a time with its replies; an emptied cell goes back to the table', () => {
  ctl.setMode('attacks');
  ctl.selectCell('c1', 'c2');
  expect(ctl.attackItems.map((x) => [x.attack.id, x.replies.map((r) => r.id)])).toEqual([
    ['s1', ['s2']],
    ['s3', ['s4']],
    ['s5', []],
  ]);
  expect(ctl.lit).toEqual(new Set(['s1', 's2']));
  ctl.showAttack(2);
  expect([ctl.focusId, ctl.attackIdx]).toEqual(['s5', 2]);
  overrides.set('s5', 'acclaim');
  expect(ctl.attackIdx).toBe(1); // 少了一句：位置夾回最後一句
  overrides.set('s1', 'acclaim');
  overrides.set('s3', 'acclaim');
  ctl.dropEmptyCell();
  expect(ctl.cell).toBeNull();
});

test('locate goes from the graph to the unit in the transcript and keeps the point', () => {
  ctl.setMode('chains');
  ctl.locate('s3');
  expect([ctl.section, ctl.focusId, ctl.pointId, ctl.mode]).toEqual(['article', 's3', 'p1', 'chains']);
  expect(calls).toContain('unpick');
  expect(moves()).toEqual(['move s3']);
});

test('play seeks once per unit within the de-duplication window, and turns following on', () => {
  ctl.follow = false;
  ctl.play('s3');
  ctl.play('s3');
  expect(moves()).toEqual(['seek 30']);
  expect([ctl.playingId, ctl.follow]).toEqual(['s3', true]);
  clock += PLAY_AGAIN;
  ctl.play('s3');
  expect(moves()).toEqual(['seek 30', 'seek 30']);
  ctl.play('s4');
  expect(ctl.playingId).toBe('s4');
});

test('play does nothing without a player that can seek, and nothing after the player failed', () => {
  seekOk = false;
  ctl.play('s3');
  expect(ctl.playingId).toBeNull();
  seekOk = true;
  ctl.unavailable();
  clock += PLAY_AGAIN;
  ctl.play('s3');
  expect(moves()).toEqual(['seek 30']);
  expect(ctl.playingId).toBeNull();
});

test('a move by the user stops following; turning it on moves to the playing unit even when it is in view', () => {
  ctl.onTime(41);
  expect(ctl.playingId).toBe('s4');
  ctl.userMoved();
  expect(ctl.follow).toBe(false);
  ctl.toggleFollow();
  expect(moves()).toEqual(['follow s4 always']);
  ctl.toggleFollow();
  expect(ctl.follow).toBe(false);
});

test('the conclusion panel turns candidates and directions in a loop; a new candidate starts at the first direction', () => {
  expect([ctl.conclusion.cand?.id, ctl.conclusion.dir]).toEqual(['c1', 0]);
  ctl.turnDir(1);
  expect(ctl.conclusion.dir).toBe(1);
  ctl.turnDir(1);
  expect(ctl.conclusion.dir).toBe(0);
  ctl.turnDir(-1);
  ctl.turnCand(-1);
  expect([ctl.conclusion.cand?.id, ctl.conclusion.dir]).toEqual(['c2', 0]);
  ctl.turnCand(1);
  expect(ctl.conclusion.cand?.id).toBe('c1');
});

test('the section filter loops through all, statement, question, cross', () => {
  ctl.turnSection(-1);
  expect(ctl.only).toBe('cross');
  ctl.turnSection(1);
  expect(ctl.only).toBe('all');
});
