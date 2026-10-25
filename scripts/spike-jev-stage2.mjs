// 第二階段：只在「可能換人」的位置（第一階段每句問「跟上一句同一人嗎」找出來的）問一個有前後文的問題。
// 用法：node --env-file=.env scripts/spike-jev-stage2.mjs <cues.json> <stage1-probs.json> <候選人逗號分隔> <主持人> [thr=0.5] [ctx=6]
import { readFileSync } from 'node:fs';

const ENDPOINT = process.env.JEV_ENDPOINT || 'https://api.typesafe.ai/v1/systemone';
const MODEL = process.env.JEV_MODEL || 'jev-1.14.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function callJev(state, questions) {
  for (let a = 0; a < 6; a++) {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { Authorization: `Bearer ${process.env.TYPESAFE_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: MODEL, state, questions }) });
    if (res.ok) return res.json();
    if (res.status === 429 || res.status === 529) { await sleep(500 * 2 ** a); continue; }
    throw new Error(`Jev ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error('rate limited');
}
const [file, probsFile, namesArg, moderator, thrArg = '0.5', ctxArg = '6'] = process.argv.slice(2);
const cues = JSON.parse(readFileSync(file, 'utf8'));
const probs = JSON.parse(readFileSync(probsFile, 'utf8'));
const names = namesArg.split(',');
const thr = Number(thrArg), CTX = Number(ctxArg);
const cands = names.map((name, i) => ({ id: `c${i + 1}`, name }));

const questions = () => {
  const who = {};
  for (const c of cands) who[c.id] = `Candidate ${c.name}`;
  who.none = 'No candidate is being introduced or is speaking';
  return {
    event: {
      type: 'choice',
      instructions:
        'This is a transcript (made by speech recognition, names may be misspelled) of a Taiwanese election platform presentation (政見發表會) with one moderator (`moderator`) and several candidates (`candidates`) who speak in turns. ' +
        '`lines_before` and `lines_after` surround `sentence`. Decide what happens at `sentence`, the first line after `lines_before`.',
      criteria: {
        candidate_starts:
          'A candidate begins their own speech at `sentence`: the moderator has just finished calling or introducing them in `lines_before`, and `sentence` and `lines_after` are the candidate speaking for themselves (for example greeting the audience or starting the platform)',
        host_takes_over:
          'A candidate has just finished their speech in `lines_before`, and the moderator starts speaking at `sentence` (for example thanking them, announcing time is up, or calling the next candidate)',
        neither: 'The same person keeps talking across this point, or the change is only a new topic, a quoted remark or an interruption that does not change who has the floor',
      },
    },
    who: {
      type: 'choice',
      instructions:
        'Which candidate has the floor right after `sentence` (if a candidate starts here), or had the floor right before it (if the moderator takes over)? Names may be misspelled. Choose none if the moderator keeps talking.',
      criteria: who,
    },
  };
};

// 第一階段的局部高點
const peaks = cues.map((c, i) => ({ i, p: probs[i] })).filter(({ i, p }) => p >= thr && probs.slice(Math.max(1, i - 4), i + 5).every((q) => q <= p));
const t0 = Date.now();
let tokens = 0;
const res = new Array(peaks.length);
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < peaks.length) {
    const k = next++;
    const { i } = peaks[k];
    const r = await callJev({
      moderator,
      candidates: names,
      lines_before: cues.slice(Math.max(0, i - CTX), i).map((c) => c.text),
      sentence: cues[i].text,
      lines_after: cues.slice(i + 1, i + 1 + CTX).map((c) => c.text),
    }, questions());
    tokens += r.usage?.input_tokens ?? 0;
    res[k] = { i, ev: r.answers.event?.choice, conf: r.answers.event?.confidence ?? 0, who: r.answers.who?.choice, whoConf: r.answers.who?.confidence ?? 0 };
  }
}));
console.error(`stage 2: ${peaks.length} requests, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${tokens} input tokens`);

if (process.env.DIAG) {
  const SC = [155, 767, 1377, 1990, 2600, 3212, 3822, 4434, 5046];
  const T = [...SC.map((t) => ['start', t]), ...SC.map((t) => ['end', t + 600])];
  for (const [kind, t] of T) {
    const near = res.filter((r) => Math.abs(cues[r.i].start - t) <= 25);
    console.log(`${kind} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} → ` + (near.length ? near.map((r) => `cue ${r.i} ${Math.round(cues[r.i].start)}s "${cues[r.i].text.slice(0, 14)}" ${r.ev}(${r.conf.toFixed(2)}) who=${r.who}(${r.whoConf.toFixed(2)})`).join(' | ') : 'NO stage-1 peak nearby'));
  }
}
const SCHED = [[155, 'c1'], [767, 'c2'], [1377, 'c3'], [1990, 'c1'], [2600, 'c2'], [3212, 'c3'], [3822, 'c1'], [4434, 'c2'], [5046, 'c3']];
const ref = cues.map((c) => { const t = SCHED.find(([st]) => c.start >= st && c.start < st + 600); return t ? t[1] : 'mod'; });
const TOL = 25;
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
for (const minConf of [0.5, 0.7]) {
  const starts = res.filter((r) => r.ev === 'candidate_starts' && r.conf >= minConf && r.who && r.who !== 'none');
  const ends = res.filter((r) => r.ev === 'host_takes_over' && r.conf >= minConf);
  // 程式組合：沒有最短長度假設，只用確認過的換人點
  const sp = new Array(cues.length).fill('mod');
  let cur = 'mod';
  const marks = [...starts.map((r) => ({ i: r.i, to: r.who })), ...ends.map((r) => ({ i: r.i, to: 'mod' }))].sort((a, b) => a.i - b.i);
  let m = 0;
  for (let i = 0; i < cues.length; i++) { while (m < marks.length && marks[m].i <= i) cur = marks[m++].to; sp[i] = cur; }
  const startsRight = SCHED.filter(([t, c]) => starts.some((r) => Math.abs(cues[r.i].start - t) <= TOL && r.who === c)).length;
  const startsWrongWho = SCHED.filter(([t, c]) => starts.some((r) => Math.abs(cues[r.i].start - t) <= TOL && r.who !== c)).length;
  const endsFound = SCHED.filter(([t]) => ends.some((r) => Math.abs(cues[r.i].start - (t + 600)) <= TOL)).length;
  const extraStarts = starts.filter((r) => !SCHED.some(([t]) => Math.abs(cues[r.i].start - t) <= TOL));
  const extraEnds = ends.filter((r) => !SCHED.some(([t]) => Math.abs(cues[r.i].start - (t + 600)) <= TOL));
  const agree = sp.filter((x, i) => x === ref[i]).length;
  const h2c = sp.filter((x, i) => ref[i] === 'mod' && x !== 'mod').length;
  const c2h = sp.filter((x, i) => ref[i] !== 'mod' && x === 'mod').length;
  const wrong = sp.filter((x, i) => ref[i] !== 'mod' && x !== 'mod' && x !== ref[i]).length;
  console.log(`conf>=${minConf}: starts right ${startsRight}/9 (right time wrong candidate ${startsWrongWho}), host-takes-over found ${endsFound}/9, extra starts ${extraStarts.length} [${extraStarts.map((r) => fmt(cues[r.i].start) + '→' + r.who).join(' ')}], extra ends ${extraEnds.length} [${extraEnds.map((r) => fmt(cues[r.i].start)).join(' ')}]`);
  console.log(`   per-cue agreement with schedule ${(agree / cues.length * 100).toFixed(1)}%, host→cand ${h2c}, cand→host ${c2h}, wrong candidate ${wrong}`);
}
