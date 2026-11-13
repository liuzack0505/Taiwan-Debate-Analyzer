// 量測「回應連結」：用 app 自己的程式（src/lib/server/reply-links.ts、jev.ts 的 hostActs、shared/exchanges.ts 的規則），
// 和標準答案（test/fixtures/tvbs-links-2026.json）比較。和分析的第二、三階段送一樣的請求：
//   第 0 步：Jev 判斷主持人和媒體的單位是不是提問（question / procedural / context），前文 4 個、後文 2 個單位
//   第 1 步：Haiku 一輪候選人發言一個請求，提出上層（整場逐字稿放在快取的前段）；第一輪先單獨送，其他 4 輪同時送
//   第 2 步：連結的種類只用規則（exchangeView 的 linkKind）
// 會呼叫 OpenRouter 和 Jev（要 OPENROUTER_API_KEY 和 TYPESAFE_API_KEY），結果和花費存在 test-results/（npm run test:e2e 會清掉這個資料夾，要留的先複製出去）。
// 候選人單位的言語行為（是不是問題）和功能（是不是攻擊）用 run 存的第一階段分類；說話者用標準答案改過的。
// 用法：node --env-file=.env --experimental-strip-types scripts/measure-links.ts [--run <id>] [--model <OpenRouter 模型>]
//       node --experimental-strip-types scripts/measure-links.ts --rescore test-results/measure-links-….json   （不呼叫服務，用現在的標準答案和規則重算）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostActs, mapPool, type HostItem } from '../src/lib/server/jev.ts';
import { candidateTurns, linkIndex, linkTranscript, linkTurn, roleName, type LinkContext, type LinkProposal, type LinkUnit } from '../src/lib/server/reply-links.ts';
import { chatFull, type ChatUsage } from '../src/lib/server/speakers.ts';
import { exchangeView, type Section, type SectionKind } from '../src/lib/shared/exchanges.ts';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const RUN = arg('--run') ?? '46c98b66-bbe8-4540-8dce-dcec4cf851c3';
const MODEL = arg('--model') ?? 'anthropic/claude-haiku-5.5';
const RESCORE = arg('--rescore');
const JEV_USD_PER_TOKEN = 0.042 / 1e6; // shared/estimates.ts 的 Jev 價錢（Jev 不回傳花費，這是估計）
const CONCURRENCY = 4; // 設定頁「同時找回應的輪數」的預設值

type Kind = 'answer' | 'rebut' | 'follow_up' | 'ritual' | 'none';
interface GoldUnit { id: string; speaker: string; start: number; section: SectionKind; text: string }
interface GoldLink { kind: Kind; parents?: string[]; review?: string }
const gold = JSON.parse(readFileSync('test/fixtures/tvbs-links-2026.json', 'utf8')) as { units: GoldUnit[]; hostActs: Record<string, string>; links: Record<string, GoldLink> };
const isCand = (sp: string) => /^c\d+$/.test(sp);

// app 的單位：一個單位一個 cue（cue 就是位置），段落是相鄰、同一種的單位
const units: LinkUnit[] = gold.units.map((u, i) => ({ id: u.id, speaker: u.speaker, text: u.text, cue: i }));
const sections: Section[] = [];
gold.units.forEach((u, i) => {
  const last = sections.at(-1);
  if (last && last.kind === u.section) last.to = i;
  else sections.push({ from: i, to: i, kind: u.section });
});
const nameOf = roleName([{ id: 'c1', name: '沈伯洋' }, { id: 'c2', name: '蔣萬安' }]);

// ---- 第 0 步：主持人和媒體的單位是不是提問（app 的 hostActs，和分析的第二階段一樣的狀態） ----
async function measureHostActs() {
  const line = (u: LinkUnit) => `${nameOf(u.speaker)}：${u.text}`;
  const items: HostItem[] = units.flatMap((u, k) => (isCand(u.speaker) ? [] : [{ id: u.id, speaker: nameOf(u.speaker), text: u.text, context: units.slice(Math.max(0, k - 4), k).map(line), contextAfter: units.slice(k + 1, k + 3).map(line) }]));
  const r = await hostActs(items, { concurrency: 8 });
  if (r.mode !== 'jev') throw new Error('Jev 在模擬模式：要 TYPESAFE_API_KEY，不能設 MOCK=1');
  return { acts: Object.fromEntries(r.results.filter(Boolean).map((x) => [x!.id, { act: x!.act, confidence: x!.confidence }])), tokens: r.inputTokens ?? 0 };
}

// ---- 第 1 步：Haiku 提出上層（app 的 linkTurn） ----
async function propose(acts: Record<string, { act: string }>) {
  const ctx: LinkContext = { units, sections, hostActOf: (id) => acts[id]?.act, nameOf };
  const transcript = linkTranscript(ctx);
  const index = linkIndex(ctx);
  const usages: ChatUsage[] = [];
  const failures: { turn: string; errors: string[] }[] = [];
  const chatFn: typeof chatFull = async (messages, opts) => {
    const r = await chatFull(messages, opts);
    usages.push(r.usage);
    return r;
  };
  const ask = async (turn: LinkUnit[]) => {
    const r = await linkTurn(turn, transcript, index, nameOf(turn[0].speaker), { chatFn, model: MODEL });
    if (r.errors.length) failures.push({ turn: turn[0].id, errors: r.errors });
    return r.proposals;
  };
  const turns = candidateTurns(units);
  const first = await ask(turns[0]); // 先做一個，讓快取寫好
  const rest = await mapPool(turns.slice(1), CONCURRENCY, ask);
  return { proposals: [first, ...rest].flatMap((x) => x ?? []), usages, failures, debateChars: transcript.length, turns: turns.length };
}

// ---- 分數 ----
// 主要的分數：上層落在標準答案上層的同一輪發言（同一位說話者連續的單位）裡就算對；strict 只算標準答案列出的單位
const turnOf = new Map<string, number>();
{
  let t = -1;
  units.forEach((u, i) => {
    if (i === 0 || units[i - 1].speaker !== u.speaker) t++;
    turnOf.set(u.id, t);
  });
}
const sameTurn = (x: string, parents: string[] | undefined) => Boolean(parents?.some((y) => turnOf.get(y) === turnOf.get(x)));
const exact = (x: string, parents: string[] | undefined) => Boolean(parents?.includes(x));
function score(pred: Map<string, string[]>, match: (x: string, parents: string[] | undefined) => boolean = sameTurn) {
  let tpUnit = 0, predUnits = 0, goldUnits = 0, edgeOk = 0, edgeAll = 0, noneOk = 0, noneAll = 0;
  for (const [id, g] of Object.entries(gold.links)) {
    const p = pred.get(id) ?? [];
    const ok = p.some((x) => match(x, g.parents));
    if (g.parents) goldUnits++;
    else noneAll++, p.length || noneOk++;
    if (p.length) predUnits++;
    if (ok) tpUnit++;
    edgeAll += p.length;
    edgeOk += p.filter((x) => match(x, g.parents)).length;
  }
  const r = (a: number, b: number) => (b ? +(a / b).toFixed(3) : null);
  return { precision: r(tpUnit, predUnits), recall: r(tpUnit, goldUnits), edgePrecision: r(edgeOk, edgeAll), noParentAgreement: r(noneOk, noneAll), predictedUnits: predUnits, goldUnits, edges: edgeAll };
}
const both = (pred: Map<string, string[]>) => ({ sameTurn: score(pred), strict: score(pred, exact) });

interface CandLabel { speechAct?: string; function?: string }
interface Raw { proposals: LinkProposal[]; hostActs: Record<string, { act: string }>; run?: string; cost: Record<string, unknown> }
function report(raw: Raw, cand: Map<string, CandLabel>) {
  const hostOk = Object.entries(gold.hostActs).filter(([id, a]) => raw.hostActs[id]?.act === a).length;
  const hostQ = Object.entries(gold.hostActs).filter(([, a]) => a === 'question').map(([id]) => id);
  const foundQ = Object.entries(raw.hostActs).filter(([, a]) => a.act === 'question').map(([id]) => id);
  // app 的規則（parentOf 不影響 linkKind）
  const view = exchangeView(units, sections, { speechActOf: (id) => cand.get(id)?.speechAct, hostActOf: (id) => raw.hostActs[id]?.act, isAttack: (id) => cand.get(id)?.function === 'attack', parentOf: () => null });
  const all = new Map(raw.proposals.map((p) => [p.id, p.parents]));
  const firstOnly = new Map(raw.proposals.filter((p) => p.parents.length).map((p) => [p.id, p.parents.slice(0, 1)]));
  const types = (pred: Map<string, string[]>) => {
    const confusion: Record<string, Record<string, number>> = {};
    let ok = 0, n = 0;
    for (const [child, parents] of pred) {
      for (const parent of parents) {
        const g = gold.links[child];
        if (!sameTurn(parent, g?.parents)) continue; // 只看連對的
        const k = view.linkKind(child, parent);
        n++;
        if (g.kind === k) ok++;
        (confusion[g.kind] ??= {})[k] = (confusion[g.kind][k] ?? 0) + 1;
      }
    }
    return { accuracy: n ? +(ok / n).toFixed(3) : null, edges: n, confusion };
  };
  return {
    hostActs: { accuracy: +(hostOk / Object.keys(gold.hostActs).length).toFixed(3), goldQuestions: hostQ, foundQuestions: foundQ },
    links: both(all),
    firstParentOnly: both(firstOnly),
    types: types(all),
    typesFirstParent: types(firstOnly),
    askingTurns: view.turns.filter((t) => t.asking).map((t) => `${t.ids[0]}–${t.ids.at(-1)}`),
    cost: raw.cost,
  };
}
const candLabels = (run: string) => new Map<string, CandLabel>(JSON.parse(readFileSync(`data/${run}/analysis.json`, 'utf8')).labels as [string, CandLabel][]);

// ---- 執行 ----
if (RESCORE) {
  const raw = JSON.parse(readFileSync(RESCORE, 'utf8')) as Raw;
  console.log(JSON.stringify(report(raw, candLabels(raw.run ?? RUN)), null, 1));
} else {
  if (!process.env.OPENROUTER_API_KEY || !process.env.TYPESAFE_API_KEY) throw new Error('要 OPENROUTER_API_KEY 和 TYPESAFE_API_KEY');
  const t0 = Date.now();
  console.log(`第 0 步：Jev 判斷 ${units.filter((u) => !isCand(u.speaker)).length} 個主持人和媒體單位…`);
  const host = await measureHostActs();
  console.log(`第 1 步：${MODEL} 標註 ${candidateTurns(units).length} 輪候選人發言…`);
  const prop = await propose(host.acts);
  const u = prop.usages;
  const sum = (f: (x: ChatUsage) => number | undefined) => u.reduce((n, x) => n + (f(x) ?? 0), 0);
  const haikuUsd = sum((x) => x.cost);
  const cost = {
    haiku: { requests: u.length, turns: prop.turns, promptTokens: sum((x) => x.prompt_tokens), cachedTokens: sum((x) => x.prompt_tokens_details?.cached_tokens), cacheWriteTokens: sum((x) => x.prompt_tokens_details?.cache_write_tokens), completionTokens: sum((x) => x.completion_tokens), reasoningTokens: sum((x) => x.completion_tokens_details?.reasoning_tokens), usd: +haikuUsd.toFixed(4) },
    jev: { requests: Object.keys(host.acts).length, inputTokens: host.tokens, usdEstimate: +(host.tokens * JEV_USD_PER_TOKEN).toFixed(4) },
    totalUsd: +(haikuUsd + host.tokens * JEV_USD_PER_TOKEN).toFixed(4),
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  const raw = { model: MODEL, run: RUN, at: new Date().toISOString(), app: true, debateChars: prop.debateChars, failures: prop.failures, hostActs: host.acts, proposals: prop.proposals, cost };
  mkdirSync('test-results', { recursive: true });
  const file = `test-results/measure-links-${raw.at.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(raw, null, 1));
  console.log(JSON.stringify(report(raw, candLabels(RUN)), null, 1));
  if (prop.failures.length) console.log('重問之後還是沒通過檢查的輪次：', JSON.stringify(prop.failures));
  console.log(`原始結果：${file}`);
}
