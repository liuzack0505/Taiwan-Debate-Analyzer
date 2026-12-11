// 量測「說話者辨識 → 講者模型 → 建議的換人點」：TVBS 直播的說話者辨識（test/fixtures/tvbs-voices-2026.json）送給講者模型，
// 和 ETtoday 文字紀錄每一輪的開頭比：名字對不對、種類對不對（taipei-debate-2026.json 的 section），還有花費和時間。
// 會呼叫 OpenRouter（要 OPENROUTER_API_KEY 和 TYPESAFE_API_KEY，不能是模擬模式）。
// 用法：node --experimental-strip-types scripts/measure-turns.ts [模型]
import { debate, tvbs } from '../test/helpers/debate.ts';
import { modelName } from '#lib/server/model-call.ts';
import { canName, nameTurns } from '#lib/server/speakers/turn-names.ts';
import { marksFromTurns, voiceTurns } from '#lib/server/speakers/voices.ts';

if (process.argv[2]) process.env.OPENROUTER_MODEL = process.argv[2];
if (!canName()) throw new Error('沒有金鑰或在模擬模式：講者模型不會被呼叫');

// 記下 OpenRouter 回報的花費
let cost = 0;
let requests = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
  const res = await realFetch(...args);
  if (String(args[0]).includes('chat/completions')) {
    requests++;
    const j = await res
      .clone()
      .json()
      .catch(() => null);
    cost += Number(j?.usage?.cost ?? 0);
  }
  return res;
}) as typeof fetch;

const cands = [
  { id: 'c1', name: '沈伯洋' },
  { id: 'c2', name: '蔣萬安' },
];
const idOf = (s: string) => (s === '沈伯洋' ? 'c1' : s === '蔣萬安' ? 'c2' : 'mod');
const TOL = 3; // 秒
const cues = Array.from({ length: 7700 }, (_, i) => ({ start: i, end: i + 1, text: '。' })); // 一秒一個 cue：時間就是 cue 編號
const vts = voiceTurns(tvbs.voices);
const t0 = Date.now();
const { names, failed } = await nameTurns({
  turns: vts,
  candidates: cands,
  moderator: '黃星樺',
  description: '2026臺北市長候選人電視辯論會（TVBS）',
});
const seconds = (Date.now() - t0) / 1000;
const { marks, kinds } = marksFromTurns({ turns: vts, names, cues });
const turns = tvbs.turns.filter((t) => t.start !== null) as { row: number; speaker: string; start: number }[];
const sectionOf = (row: number) => debate.turns.find((t) => t.row === row)?.section ?? null;

// 輪次開頭：附近有建議嗎？名字對嗎？
let found = 0;
let rightName = 0;
let unknownAtTurn = 0;
const missed: string[] = [];
const wrong: string[] = [];
for (const t of turns) {
  const m = marks
    .filter((x) => Math.abs(x.cue - t.start) <= TOL)
    .sort((a, b) => Math.abs(a.cue - t.start) - Math.abs(b.cue - t.start))[0]; // 最近的建議
  if (!m) {
    missed.push(`${t.row} ${t.speaker} @${Math.round(t.start)}s`);
    continue;
  }
  found++;
  if (m.unknown) unknownAtTurn++;
  else if (m.speaker === idOf(t.speaker)) rightName++;
  else wrong.push(`${t.row} ${t.speaker} @${Math.round(t.start)}s：建議 ${m.speaker}`);
}
// 種類：每一輪開頭的種類（往前找最近的建議種類）和文字紀錄的 section 比
const kindAt = (t: number) => [...kinds].filter(([c]) => c <= t + TOL).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
let kindRight = 0;
let kindTotal = 0;
const kindWrong: string[] = [];
for (const t of turns) {
  const want = sectionOf(t.row);
  if (!want) continue;
  kindTotal++;
  const got = kindAt(t.start);
  if (got === want) kindRight++;
  else kindWrong.push(`${t.row} ${t.speaker}：${want} → ${got}`);
}
const extra = marks.filter((m) => !turns.some((t) => Math.abs(m.cue - t.start) <= TOL));
const unknownNames = names.filter((n) => n.speaker === null).length;

console.log(
  `模型 ${modelName()}：${vts.length} 個說話段，${requests} 個請求（${failed} 批沒有答案），${seconds.toFixed(0)} 秒，US$${cost.toFixed(4)}`,
);
console.log(
  `ETtoday 輪次 ${turns.length}：附近 ${TOL} 秒內有建議 ${found}（名字對 ${rightName}、不知道是誰 ${unknownAtTurn}、名字錯 ${found - rightName - unknownAtTurn}），沒有 ${missed.length}`,
);
if (missed.length) console.log('  沒有建議的輪次：', missed.join('；'));
if (wrong.length) console.log('  名字錯的輪次：', wrong.join('；'));
console.log(
  `建議 ${marks.length}：不在輪次開頭的 ${extra.length}；不知道是誰的說話段 ${unknownNames}，不知道是誰的建議 ${marks.filter((m) => m.unknown).length}`,
);
console.log(`種類：${kindRight} / ${kindTotal} 對`);
if (kindWrong.length) console.log('  種類錯的輪次：', kindWrong.join('；'));
