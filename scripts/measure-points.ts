// 印出一場辯論的「討論點」：用 app 自己的程式（src/lib/server/discussion-points.ts 的提示詞、請求和檢查），
// 資料來自一筆做過分析的 run（data/<id>/）：單位、段落、主持人和媒體單位的作用。沒有標準答案：討論點是用讀的檢查，
// 這一支讓改提示詞之前、之後的結果可以對照（結果和花費存在 test-results/；npm run test:e2e 會清掉這個資料夾，要留的先複製出去）。
// 會呼叫 OpenRouter（要 OPENROUTER_API_KEY）。
// 用法：node --env-file=.env --experimental-strip-types scripts/measure-points.ts [--run <id>] [--model <OpenRouter 模型>] [--full]
//   --full：每個單位印全文（預設印前 60 個字）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildItems, savedBuild } from '../src/lib/server/analysis.ts';
import { findPoints } from '../src/lib/server/discussion-points.ts';
import { linkIndex, linkTranscript, roleName, type LinkUnit } from '../src/lib/server/reply-links.ts';
import { chatFull, type ChatUsage } from '../src/lib/server/speakers.ts';
import { pointsOf } from '../src/lib/shared/exchanges.ts';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const RUN = arg('--run') ?? '46c98b66-bbe8-4540-8dce-dcec4cf851c3';
const MODEL = arg('--model') ?? 'anthropic/claude-haiku-5.5';
const FULL = process.argv.includes('--full');

const dir = path.join(process.env.DATA_DIR ?? 'data', RUN);
const read = (f: string) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
const a = read('analysis.json');
const built = buildItems({ transcript: read('transcript.json'), speakers: read('speakers.json'), groups: a.groups, ...savedBuild(a) });
const acts = new Map<string, { act: string }>(a.hostActs ?? []);
const name = roleName(built.cands);
const ctx = { units: built.sents as LinkUnit[], sections: a.sections, hostActOf: (id: string) => acts.get(id)?.act, nameOf: name };

const usages: ChatUsage[] = [];
const t0 = Date.now();
const r = await findPoints(linkTranscript(ctx), linkIndex(ctx), {
  model: MODEL,
  chatFn: async (messages, opts) => {
    const out = await chatFull(messages, opts);
    usages.push(out.usage);
    return out;
  },
});
const seconds = (Date.now() - t0) / 1000;

const byId = new Map(built.sents.map((s) => [s.id, s]));
const of = pointsOf(r.points);
const text = (t: string) => (FULL || [...t].length <= 60 ? t : `${[...t].slice(0, 60).join('')}…`);
for (const p of r.points) {
  console.log(`\n### ${p.id} ${p.title}（${p.units.length} 段）`);
  for (const id of p.units) {
    const s = byId.get(id)!;
    const also = of.get(id)!.filter((x) => x !== p.id);
    console.log(`  ${id} ${name(s.speaker)}：${text(s.text)}${also.length ? `  ［也在 ${also.join('、')}］` : ''}`);
  }
}
const cands = built.sents.filter((s) => /^c\d+$/.test(s.speaker));
const several = [...of.entries()].filter(([, ps]) => ps.length > 1);
const hostQuestions = built.sents.filter((s) => !/^c\d+$/.test(s.speaker) && s.speaker !== 'trimmed' && acts.get(s.id)?.act === 'question');
const summary = {
  run: RUN,
  model: MODEL,
  seconds,
  requests: r.requests,
  cost: r.cost,
  usage: usages,
  points: r.points.length,
  unitsInAPoint: of.size,
  unitsInSeveral: several.length,
  candidateUnits: cands.length,
  candidateUnitsInNone: cands.filter((s) => !of.has(s.id)).length,
  hostQuestions: hostQuestions.length,
  hostQuestionsInNone: hostQuestions.filter((s) => !of.has(s.id)).length,
  sizes: r.points.map((p) => p.units.length),
  errors: r.errors,
};
console.log(`\n討論點 ${summary.points} 個；在討論點的單位 ${summary.unitsInAPoint}（其中 ${summary.unitsInSeveral} 個在兩個以上）；候選人的單位 ${summary.candidateUnits}，不在任何討論點 ${summary.candidateUnitsInNone}；主持人和媒體的提問 ${summary.hostQuestions}，不在任何討論點 ${summary.hostQuestionsInNone}`);
console.log(`請求 ${r.requests} 個，${seconds.toFixed(1)} 秒，US$${r.cost.toFixed(4)}${r.errors.length ? `；沒解決的問題：\n  ${r.errors.join('\n  ')}` : ''}`);
if (several.length) console.log(`在兩個以上討論點的單位：${several.map(([id, ps]) => `${id}（${ps.join('、')}）`).join('，')}`);

mkdirSync('test-results', { recursive: true });
const file = `test-results/measure-points-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(file, JSON.stringify({ ...summary, result: r.points }, null, 1));
console.log(`存到 ${file}`);
