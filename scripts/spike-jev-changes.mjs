// 實驗：不問「這句是誰說的」，只問「這句和上一句是同一個人說的嗎」，抓出每一個換人的位置。
// 用法：node --env-file=.env scripts/spike-jev-changes.mjs debate <cues.json>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ENDPOINT = process.env.JEV_ENDPOINT || 'https://api.typesafe.ai/v1/systemone';
const MODEL = process.env.JEV_MODEL || 'jev-1.14.0';
const CONCURRENCY = Number(process.env.JEV_CONCURRENCY || 8);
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
const Q = {
  changed: {
    type: 'noul',
    instructions:
      'This is a transcript (made by speech recognition, names may be misspelled) of a Taiwanese election platform presentation (政見發表會) with one moderator and several candidates who speak in turns. ' +
      '`previous_lines` are the lines just before `sentence`, in order. Is `sentence` said by a DIFFERENT person than the one who said the last line of `previous_lines`? ' +
      'Answer yes when the speaker changes, for example the moderator finishes calling or thanking someone and a candidate begins their own speech, or a candidate finishes and the moderator takes over. ' +
      'Answer no when the same person simply continues talking, even if the topic changes.',
  },
};
const [mode, file] = process.argv.slice(2);
const cues = JSON.parse(readFileSync(file, 'utf8'));
const cache = process.env.SPIKE_EVENTS;
let probs;
if (cache && existsSync(cache)) probs = JSON.parse(readFileSync(cache, 'utf8'));
else {
  const t0 = Date.now(); let tokens = 0; let next = 1;
  probs = new Array(cues.length).fill(0);
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < cues.length) {
      const i = next++;
      const r = await callJev({ previous_lines: cues.slice(Math.max(0, i - 3), i).map((c) => c.text), sentence: cues[i].text }, Q);
      tokens += r.usage?.input_tokens ?? 0;
      probs[i] = r.answers.changed?.noul ?? 0;
    }
  }));
  console.error(`jev: ${cues.length - 1} requests, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${tokens} input tokens`);
  if (cache) writeFileSync(cache, JSON.stringify(probs));
}
// 已知的換人位置（說明裡的時間表）：每位候選人開始講的時間，以及講滿 10 分鐘後主持人接手的時間
const STARTS = [155, 767, 1377, 1990, 2600, 3212, 3822, 4434, 5046];
const TRUE = [...STARTS.map((t) => ({ t, kind: 'candidate starts' })), ...STARTS.map((t) => ({ t: t + 600, kind: 'host takes over' }))];
const TOL = 25; // 秒
// 取局部高點（前後各 4 句內最大）且機率 >= thr
const peaks = (thr) => cues.map((c, i) => ({ i, t: c.start, p: probs[i] })).filter(({ i, p }) => p >= thr && probs.slice(Math.max(1, i - 4), i + 5).every((q) => q <= p));
for (const thr of [0.3, 0.5, 0.7, 0.9]) {
  const pk = peaks(thr);
  const hit = TRUE.filter((x) => pk.some((q) => Math.abs(q.t - x.t) <= TOL));
  const fp = pk.filter((q) => !TRUE.some((x) => Math.abs(q.t - x.t) <= TOL));
  console.log(`thr ${thr}: detected ${pk.length}, true boundaries found ${hit.length}/${TRUE.length} (starts ${hit.filter((x) => x.kind === 'candidate starts').length}/9, ends ${hit.filter((x) => x.kind === 'host takes over').length}/9), extra ${fp.length}`);
}
const pk = peaks(0.5);
console.log('detected @0.5 (seconds):', pk.map((q) => `${Math.floor(q.t / 60)}:${String(Math.round(q.t % 60)).padStart(2, '0')}`).join(' '));
console.log('missed @0.5:', TRUE.filter((x) => !pk.some((q) => Math.abs(q.t - x.t) <= TOL)).map((x) => `${Math.floor(x.t / 60)}:${String(x.t % 60).padStart(2, '0')} ${x.kind}`).join(' | ') || 'none');
console.log('extra @0.5:', pk.filter((q) => !TRUE.some((x) => Math.abs(q.t - x.t) <= TOL)).map((q) => `${Math.floor(q.t / 60)}:${String(Math.round(q.t % 60)).padStart(2, '0')}(${q.p.toFixed(2)})`).join(' ') || 'none');
