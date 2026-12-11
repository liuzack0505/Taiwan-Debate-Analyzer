// 開始分析之前的決定（planAnalysis）：純函式，不用假的 Jev、不用資料夾，每一種「模式 × 存好的狀態」直接測
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import type { AnalysisFile, UnitsFile } from '#lib/rule/saved-run.ts';
import type { StageName, StageStatus } from '#lib/definition/type/run.ts';
import type { Label } from '#lib/definition/type/unit.ts';
import { analysisFile, savedRunOf, settings, speakersFile } from '../../helpers/saved-run.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-analysis-plan-')), 'data');
const { buildItems, planAnalysis, UnitsNotDone } = await import('#lib/server/analysis/analysis-job.ts');
const { splitTurns } = await import('#lib/rule/turns.ts');
const { speakerCues } = await import('#lib/rule/saved-run.ts');

// 主持人 0、甲 1–3、乙 4–5；每句都夠長
const cues = Array.from({ length: 6 }, (_, i) => ({
  start: i,
  end: i + 1,
  text: `這是第${i}句比較長的政見發言內容。`,
}));
const who = ['mod', 'c1', 'c1', 'c1', 'c2', 'c2'];
const speakers = speakersFile({
  candidates: [
    { id: 'c1', number: 1, name: '甲' },
    { id: 'c2', number: 2, name: '乙' },
  ],
  speakers: who,
  segments: [],
});
const transcript = { cues } as never;
const sc = speakerCues({ cues }, speakers);
// 切分單位：每一輪都切好（甲 1–2 一個單位、3 一個；乙一個），字數 8
const unitsFile = (all = true): UnitsFile => ({
  model: 'm',
  minUnitChars: 8,
  turns: splitTurns(sc.cues, sc.who)
    .filter((t) => all || t.speaker !== 'c2')
    .map((t) => ({
      speaker: t.speaker,
      from: t.cues[0],
      to: t.cues.at(-1)!,
      starts: t.speaker === 'c1' ? [1, 3] : [t.cues[0]],
      fallback: t.speaker === 'c2',
    })),
});
const current = settings({ jevModel: 'jev-now', exchangeModel: 'ex-now', minUnitChars: 20, contextBefore: 9 });
const groups = [0, 1, 3, 4];
const built = buildItems({ transcript: { cues }, speakers, groups, minChars: 8, contextBefore: 4, contextAfter: 1 });
const label = (id: string): [string, Label] => [id, { id, function: 'acclaim' } as Label];

const saved = (
  files: { units?: UnitsFile | null; analysis?: AnalysisFile | null; text?: string },
  stages: Partial<Record<StageName, StageStatus>> = {},
) =>
  savedRunOf(
    {
      transcript: files.text ? ({ cues: cues.map((c) => ({ ...c, text: files.text! })) } as never) : transcript,
      speakers,
      units: files.units ?? null,
      analysis: files.analysis ?? null,
    },
    stages,
  );
const refusal = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return null;
};

test("restart: groups and split info come from the unit step; the settings are the current ones with the units' own minChars", () => {
  const p = planAnalysis(saved({ units: unitsFile() }), 'restart', current);
  expect(p.groups).toEqual(groups);
  expect(p.split).toEqual({ turns: 2, fallback: 1, model: 'm' }); // 主持人只有一句：不用問模型
  expect(p.cfg).toEqual({ ...current, minUnitChars: 8 });
  expect([p.labels.size, p.tokens, p.expected, p.done, p.savedMeta]).toEqual([
    0,
    0,
    built.items.length,
    undefined,
    undefined,
  ]);
});

test('restart refuses: no transcript or speakers, no punctuation, units not done (and says whether the unit step must go back to pending)', () => {
  expect(refusal(() => planAnalysis(saved({ units: unitsFile() }, { speakers: 'pending' }), 'restart', current))).toBe(
    '請先完成抓字幕和切分講者',
  );
  expect(
    refusal(() => planAnalysis(saved({ units: unitsFile(), text: '沒有標點的一句話' }), 'restart', current)),
  ).toMatch(/沒有標點/);
  const missingTurn = (() => {
    try {
      planAnalysis(saved({ units: unitsFile(false) }), 'restart', current);
    } catch (e) {
      return e;
    }
  })();
  expect(missingTurn).toBeInstanceOf(UnitsNotDone);
  expect((missingTurn as InstanceType<typeof UnitsNotDone>).markPending).toBe(true);
  const notStarted = (() => {
    try {
      planAnalysis(saved({ units: unitsFile() }, { units: 'pending' }), 'restart', current);
    } catch (e) {
      return e;
    }
  })();
  expect((notStarted as InstanceType<typeof UnitsNotDone>).markPending).toBe(false);
});

const partial = analysisFile({
  complete: false,
  groups,
  fingerprint: built.fingerprint,
  settings: settings({ minUnitChars: 8 }),
  labels: [label(built.items[0].id)],
  meta: { mode: 'jev', model: 'jev-old', tokens: 7, exchangeModel: null, modelCost: 0.2, exchangeFailed: [] },
  links: [['u', { replyTo: [] } as never]],
});

test('continue: the saved groups, settings, labels, tokens and links; refused without a partial analysis or for another fingerprint', () => {
  const p = planAnalysis(saved({ units: unitsFile(), analysis: partial }), 'continue', current);
  expect([p.groups, p.cfg, p.labels.size, p.tokens, p.savedMeta]).toEqual([
    groups,
    partial.settings,
    1,
    7,
    { mode: 'jev', model: 'jev-old' },
  ]);
  expect(p.done).toEqual({ links: partial.links, points: undefined, modelCost: 0.2, exchangeFailed: [] });
  expect(refusal(() => planAnalysis(saved({ analysis: { ...partial, complete: true } }), 'continue', current))).toBe(
    '沒有可以接續的分析，請重跑',
  );
  expect(
    refusal(() => planAnalysis(saved({ analysis: { ...partial, fingerprint: 'x' } }), 'continue', current)),
  ).toMatch(/無法接續/);
});

test('exchanges: current models with the saved units and context; refused without groups or with units not classified', () => {
  const all = { ...partial, complete: true, labels: built.items.map((it) => label(it.id)) };
  const p = planAnalysis(saved({ analysis: all }), 'exchanges', current);
  expect(p.cfg).toEqual({ ...current, minUnitChars: 8, contextBefore: 4, contextAfter: 1 });
  expect([p.labels.size, p.done]).toEqual([built.items.length, undefined]);
  expect(
    refusal(() => planAnalysis(saved({ analysis: { ...all, groups: undefined as never } }), 'exchanges', current)),
  ).toMatch(/沒有可以只重做交鋒/);
  expect(refusal(() => planAnalysis(saved({ analysis: partial }), 'exchanges', current))).toBe(
    `還有 ${built.items.length - 1} 句沒有分類，請先按「開始分析」接著分類`,
  );
});
