// 量測「切單位」：用 2026 台北市長辯論（ETtoday 文字紀錄）裡切好的單位當答案，
// 比較語言模型的切法和「一句一個單位」，算切點的 precision / recall / F1。會用 .env 的 OPENROUTER_API_KEY 呼叫模型。
// 用法：node --env-file=.env --experimental-strip-types scripts/measure-units.ts [--gold hand|claude]
//   hand（預設）：人工切的 5 輪；claude：Claude 切的整場辯論（每一輪發言，包括主持人）。SPLIT_MODEL 可以換模型（預設 anthropic/claude-haiku-5.5）
import { claudeUnits, debate as fixture, handUnits } from '../test/helpers/debate.ts';
import { splitModel, splitTurn, type SplitTurn } from '#lib/server/unit-split.ts';
import { buildSentences, unitStarts } from '#lib/rule/segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';

// 像雲端辨識那樣：每個標點後面切成一段
const toCues = (text: string): Cue[] =>
  text
    .replace(/\n/g, '')
    .split(/(?<=[，。？！、；：])/)
    .filter((t) => t.trim())
    .map((t, k) => ({ start: k, end: k + 1, text: t }));

function handStarts(units: string[], cues: Cue[]): number[] {
  const at = new Map<number, number>();
  let pos = 0;
  cues.forEach((c, i) => (at.set(pos, i), (pos += c.text.length)));
  let p = 0;
  return units.map((u) => {
    const i = at.get(p)!;
    p += u.replace(/\n/g, '').length;
    return i;
  });
}

// 一輪發言的第一段一定是開頭，不算；只比較中間的切點
const score = (pred: number[], gold: number[]) => {
  const P = new Set(pred.slice(1));
  const G = new Set(gold.slice(1));
  const tp = [...P].filter((x) => G.has(x)).length;
  return { tp, p: P.size, g: G.size };
};
const f1 = ({ tp, p, g }: { tp: number; p: number; g: number }) => {
  const prec = p ? tp / p : 1;
  const rec = g ? tp / g : 1;
  return {
    prec: +prec.toFixed(2),
    rec: +rec.toFixed(2),
    f1: +(prec + rec ? (2 * prec * rec) / (prec + rec) : 0).toFixed(2),
  };
};

const total = { model: { tp: 0, p: 0, g: 0 }, sentence: { tp: 0, p: 0, g: 0 } };
let fallbacks = 0;
const gold = process.argv.includes('--gold') ? process.argv[process.argv.indexOf('--gold') + 1] : 'hand';
if (gold !== 'hand' && gold !== 'claude') throw new Error('--gold 只能是 hand 或 claude');
const rows = Object.keys(gold === 'hand' ? fixture.handSplit : fixture.claudeSplit);
for (const row of rows) {
  const units = gold === 'hand' ? handUnits(row) : claudeUnits(row);
  const turn = fixture.turns.find((t) => String(t.row) === row)!;
  const cues = toCues(turn.text);
  const want = handStarts(units, cues);
  const sentences = unitStarts(
    buildSentences(
      cues,
      cues.map(() => 'x'),
      { version: 3 },
    ),
  );
  const t: SplitTurn = { speaker: 'x', cues: cues.map((_, i) => i), sentenceStarts: sentences };
  const r = await splitTurn(t, cues, turn.label);
  if (r.fallback) fallbacks++;
  const model = unitStarts(
    buildSentences(
      cues,
      cues.map(() => 'x'),
      { version: 4, groups: r.starts },
    ),
  );
  const sm = score(model, want);
  const ss = score(sentences, want);
  for (const k of ['tp', 'p', 'g'] as const) {
    total.model[k] += sm[k];
    total.sentence[k] += ss[k];
  }
  console.log(
    `${row} ${turn.label}：答案 ${want.length} 個單位，模型 ${model.length}${r.fallback ? '（退回）' : ''}，句子 ${sentences.length}；模型`,
    f1(sm),
    '句子',
    f1(ss),
  );
}
console.log(`\n答案 ${gold}（${rows.length} 輪），模型 ${splitModel()}，退回 ${fallbacks} 輪`);
console.log('全部　模型', f1(total.model), '　一句一個單位', f1(total.sentence));
