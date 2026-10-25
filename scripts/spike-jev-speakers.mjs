// 實驗：用 Jev 判斷「主持人的哪一句在交棒／結束」，再用程式組成發言段落。
// 用法：node --env-file=.env scripts/spike-jev-speakers.mjs sample
//       node --env-file=.env scripts/spike-jev-speakers.mjs debate <cues.json> <候選人逗號分隔> [參考turns.log]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ENDPOINT = process.env.JEV_ENDPOINT || 'https://api.typesafe.ai/v1/systemone';
const MODEL = process.env.JEV_MODEL || 'jev-1.14.0';
const CONCURRENCY = Number(process.env.JEV_CONCURRENCY || 8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callJev(state, questions) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.TYPESAFE_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, state, questions }),
    });
    if (res.ok) return res.json();
    if (res.status === 429 || res.status === 529) { await sleep(500 * 2 ** attempt); continue; }
    throw new Error(`Jev ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error('Jev rate limited');
}

function questions(candidates) {
  const who = {};
  for (const c of candidates) who[c.id] = `Candidate ${c.name}`;
  who.none = 'No candidate is named or addressed';
  return {
    floor_event: {
      type: 'choice',
      instructions:
        'This is a transcript (made by speech recognition, so names can be misspelled) of a Taiwanese election platform presentation (政見發表會). ' +
        '`sentence` is one line; `context_before` and `context_after` are the lines around it. ' +
        'Judge only what `sentence` does in the structure of the event, not what a candidate says about policy.',
      criteria: {
        handover:
          'The moderator or announcer calls a candidate to the floor or says who speaks next (for example 請某某先生發表, 接下來由某某發言, 現在請某某), so that candidate is about to start speaking',
        end_turn:
          "The moderator signals that the current speaker's time is over or thanks the speaker at the end of the turn (for example 時間到, 謝謝某某先生, 請結束發言)",
        none: 'Anything else, including ordinary speech by a candidate and procedural explanations that do not call anyone to speak or end a turn',
      },
    },
    role: {
      type: 'choice',
      instructions:
        'Who is speaking `sentence`: the moderator or a candidate? `moderator` is the name of the event host. ' +
        'The host runs the event: introduces the rules, calls candidates to speak, keeps time, thanks speakers, makes procedural announcements. ' +
        'A candidate presents their own platform, criticizes or answers others, greets the audience as part of their own speech, or asks for votes. ' +
        'Use `context_before` and `context_after` only to understand `sentence`.',
      criteria: {
        host: 'The moderator or an announcer is speaking: procedure, rules, calling or thanking a candidate, time keeping, opening or closing the event',
        candidate: 'A candidate is speaking for themselves (platform, policy, criticism, answers, greeting the audience in their own speech, asking for votes)',
        unclear: 'Cannot tell from the text',
      },
    },
    which: {
      type: 'choice',
      instructions: 'Which candidate is called to speak, thanked, or whose time is over in `sentence` (looking at the nearby lines if the name is split across lines)? Names may be misspelled by speech recognition.',
      criteria: who,
    },
  };
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

async function run(cues, candidates, { before = 4, after = 3 } = {}) {
  const cache = process.env.SPIKE_EVENTS;
  if (cache && existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const q = questions(candidates);
  const t0 = Date.now();
  let tokens = 0;
  const events = await pool(cues, CONCURRENCY, async (c, i) => {
    const state = {
      moderator: process.env.SPIKE_MODERATOR || 'the moderator',
      candidates: candidates.map((x) => x.name),
      context_before: cues.slice(Math.max(0, i - before), i).map((x) => x.text),
      sentence: c.text,
      context_after: cues.slice(i + 1, i + 1 + after).map((x) => x.text),
    };
    const r = await callJev(state, q);
    tokens += r.usage?.input_tokens ?? 0;
    const f = r.answers.floor_event, w = r.answers.which, ro = r.answers.role;
    return { ev: f?.choice, conf: f?.confidence ?? 0, who: w?.choice, whoConf: w?.confidence ?? 0, role: ro?.choice, roleConf: ro?.confidence ?? 0 };
  });
  if (cache) writeFileSync(cache, JSON.stringify(events));
  console.error(`jev: ${cues.length} requests, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${tokens} input tokens`);
  return events;
}

// 事件 → 發言人陣列（程式規則）：
// 1. handover 連續出現（一次報號拆成好幾段）時，從最後一段之後才算開始。
// 2. （ignoreEarly）候選人剛開始發言 minTurn 秒內出現的 handover，通常是他致詞時點到別人的名字，忽略。
// 3. （dropShort）比 minTurn 秒還短的候選人段落視為誤判，併回主持人。
function buildSpeakers(cues, events, { thr = 0.5, minTurn = 120, ignoreEarly = false, dropShort = false, startOnly = false, byRole = false } = {}) {
  if (byRole) return buildByRole(cues, events, { thr });
  const sp = new Array(cues.length).fill('mod');
  let cur = 'mod';
  let pending = null;
  let turnStart = 0;
  for (let i = 0; i < cues.length; i++) {
    const e = events[i];
    let isHand = e.ev === 'handover' && e.conf >= thr && e.who && e.who !== 'none';
    const isEnd = !startOnly && e.ev === 'end_turn' && e.conf >= thr;
    if (ignoreEarly && isHand && cur !== 'mod' && !pending && cues[i].start - turnStart < minTurn) isHand = false;
    if (isHand) { pending = e.who; cur = 'mod'; sp[i] = 'mod'; continue; }
    if (pending) { cur = pending; pending = null; turnStart = cues[i].start; }
    if (isEnd && cur !== 'mod') { sp[i] = cur; cur = 'mod'; continue; }
    sp[i] = cur;
  }
  if (dropShort) {
    let k = 0;
    while (k < sp.length) {
      let m = k;
      while (m + 1 < sp.length && sp[m + 1] === sp[k]) m++;
      if (sp[k] !== 'mod' && cues[m].start + 2 - cues[k].start < minTurn) for (let x = k; x <= m; x++) sp[x] = 'mod';
      k = m + 1;
    }
  }
  return sp;
}

// 角色版：每句先問「主持人還是候選人在說話」，候選人是誰則靠「被點名上台」的事件。
// 主持人句 → mod；候選人句 → 最近一次點名的候選人（一次點名只用一次，之後同一位繼續講到下次點名）
function buildByRole(cues, events, { thr = 0.5, roleThr = 0.5 } = {}) {
  const sp = new Array(cues.length).fill('mod');
  let cand = null; // 目前的候選人
  let pending = null;
  for (let i = 0; i < cues.length; i++) {
    const e = events[i];
    if (e.ev === 'handover' && e.conf >= thr && e.who && e.who !== 'none') pending = e.who;
    const host = e.role === 'host' && e.roleConf >= roleThr;
    if (host) { sp[i] = 'mod'; continue; }
    if (pending) { cand = pending; pending = null; }
    sp[i] = cand ?? 'mod';
  }
  return sp;
}

const VARIANTS = { role: { byRole: true }, none: {}, early: { ignoreEarly: true }, short: { dropShort: true }, both: { ignoreEarly: true, dropShort: true }, 'start-only+both': { startOnly: true, ignoreEarly: true, dropShort: true }, 'start-only+short': { startOnly: true, dropShort: true }, 'start-only': { startOnly: true } };

const [mode, file, namesArg, refLog] = process.argv.slice(2);
if (mode === 'sample') {
  const s = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url)));
  const truth = JSON.parse(readFileSync(new URL('./sample-truth.json', import.meta.url)));
  const cands = s.candidates.map((c, i) => ({ id: `c${i + 1}`, name: c.name }));
  const events = await run(s.cues, cands);
  for (const [name, v] of Object.entries(VARIANTS)) for (const thr of [0.3, 0.5]) {
    const sp = buildSpeakers(s.cues, events, { thr, minTurn: 20, ...v }); // 範例資料很短，最短發言用 20 秒
    const ok = sp.filter((x, i) => x === truth[i]).length;
    console.log(`variant ${name} thr ${thr}: accuracy ${(ok / truth.length).toFixed(4)} (${ok}/${truth.length})`);
  }
  const sp = buildSpeakers(s.cues, events, { thr: 0.5, minTurn: 20 });
  const wrong = sp.map((x, i) => (x === truth[i] ? null : `${i}:${truth[i]}→${x}`)).filter(Boolean);
  console.log('mismatches @0.5:', wrong.slice(0, 30).join(' '));
} else {
  const cues = JSON.parse(readFileSync(file, 'utf8'));
  const cands = namesArg.split(',').map((name, i) => ({ id: `c${i + 1}`, name }));
  const events = await run(cues, cands);
  const SCHED = [[155, 'c1'], [767, 'c2'], [1377, 'c3'], [1990, 'c1'], [2600, 'c2'], [3212, 'c3'], [3822, 'c1'], [4434, 'c2'], [5046, 'c3']];
  const startAt = (sp, t) => { const i = cues.findIndex((c) => c.start >= t); return sp.slice(i, i + 12).filter((x) => x !== 'mod')[0] ?? 'mod'; };
  for (const [name, v] of Object.entries(VARIANTS)) {
    const sp = buildSpeakers(cues, events, { thr: 0.5, ...v });
    const ok = SCHED.filter(([t, c]) => startAt(sp, t) === c).length;
    const nt = sp.filter((x, i) => i && x !== sp[i - 1]).length;
    let agree = '';
    {
      // 參考答案：說明裡的時間表，每位候選人從列出的時間開始講 10 分鐘（約略值，開頭結尾會差幾秒）
      const ref = cues.map((c) => { const t = SCHED.find(([st]) => c.start >= st && c.start < st + 600); return t ? t[1] : 'mod'; });
      const ok2 = sp.filter((x, i) => x === ref[i]).length;
      const hostAsCand = sp.filter((x, i) => ref[i] === 'mod' && x !== 'mod').length;
      const candAsHost = sp.filter((x, i) => ref[i] !== 'mod' && x === 'mod').length;
      const wrongCand = sp.filter((x, i) => ref[i] !== 'mod' && x !== 'mod' && x !== ref[i]).length;
      agree = `, agreement with schedule ${(ok2 / cues.length * 100).toFixed(1)}% (host cues given to a candidate ${hostAsCand}, candidate cues given to host ${candAsHost}, wrong candidate ${wrongCand})`;
    }
    console.log(`variant ${name}: turn changes ${nt}, schedule starts right ${ok}/9${agree}`);
  }
  const sp = buildSpeakers(cues, events, { thr: 0.5, ignoreEarly: true, dropShort: true });
  const turns = [];
  sp.forEach((x, i) => { if (i === 0 || x !== sp[i - 1]) turns.push({ i, t: Math.round(cues[i].start), s: x }); });
  console.log('turns:', turns.length);
  for (const t of turns) console.log(`turn @${t.i} ${t.t}s ${t.s}`);
  if (refLog) {
    const ref = new Array(cues.length).fill('mod');
    const rt = [...readFileSync(refLog, 'utf8').matchAll(/turn @(\d+) \d+s (\w+)/g)].map((m) => ({ i: +m[1], s: m[2] }));
    rt.forEach((t, k) => { for (let i = t.i; i < (rt[k + 1]?.i ?? cues.length); i++) ref[i] = t.s; });
    const ok = sp.filter((x, i) => x === ref[i]).length;
    console.log(`agreement with LLM single-call turns: ${(ok / cues.length).toFixed(4)} (${ok}/${cues.length})`);
  }
}
