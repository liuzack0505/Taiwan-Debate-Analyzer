// 比較不同 OpenRouter 模型切分講者（整份逐字稿一次送出，不給影片說明／時間表，和 Jev 實驗同條件）。
// 用法：node --env-file=.env scripts/spike-split-models.mjs <模型id> <cues.json> <候選人逗號分隔>
import { readFileSync } from 'node:fs';
import { chat, identify } from '../lib/speakers.js';

const [model, file, namesArg] = process.argv.slice(2);
process.env.OPENROUTER_MODEL = model;
const cues = JSON.parse(readFileSync(file, 'utf8'));
const candidates = namesArg.split(',').map((name, i) => ({ id: `c${i + 1}`, number: null, name }));
const SCHED = [[155, 'c1'], [767, 'c2'], [1377, 'c3'], [1990, 'c1'], [2600, 'c2'], [3212, 'c3'], [3822, 'c1'], [4434, 'c2'], [5046, 'c3']];
const ref = cues.map((c) => { const t = SCHED.find(([st]) => c.start >= st && c.start < st + 600); return t ? t[1] : 'mod'; });

const t0 = Date.now();
let res;
try {
  // MERGE_USER=1：有些模型（例如 Content Safety）不收 system 訊息，也要求 user/assistant 交替，所以全部併成一則 user 訊息
  const chatFn = process.env.MERGE_USER
    ? (messages, opts) => chat([{ role: 'user', content: messages.map((m) => m.content).join('\n\n---\n\n') }], opts)
    : chat;
  res = await identify({ cues, candidates, meta: null, retries: 1, chatFn });
} catch (e) {
  console.log(`${model}: FAILED after ${((Date.now() - t0) / 1000).toFixed(0)} s: ${e.message.slice(0, 200)}`);
  process.exit(0);
}
const secs = ((Date.now() - t0) / 1000).toFixed(0);
const score = (sp, label) => {
  const startAt = (t) => { const i = cues.findIndex((c) => c.start >= t - 20); return sp.slice(i, i + 40).filter((x) => x !== 'mod')[0] ?? 'mod'; };
  const ok = SCHED.filter(([t, c]) => startAt(t) === c).length;
  const agree = sp.filter((x, i) => x === ref[i]).length;
  const hostAsCand = sp.filter((x, i) => ref[i] === 'mod' && x !== 'mod').length;
  const wrong = sp.filter((x, i) => ref[i] !== 'mod' && x !== 'mod' && x !== ref[i]).length;
  const changes = sp.filter((x, i) => i && x !== sp[i - 1]).length;
  console.log(`${model} [${label}] ${secs} s: turn changes ${changes}, schedule starts right ${ok}/9, agreement ${(agree / cues.length * 100).toFixed(1)}%, host→cand ${hostAsCand}, wrong candidate ${wrong}`);
};
score(res.speakers, 'as returned');
// 只取「新候選人開始」的點，之後一直算同一位，直到下一個開始（和 Jev 的 start-only 同一種算法）
const so = new Array(cues.length).fill('mod');
let cur = 'mod';
res.speakers.forEach((x, i) => { if (x !== 'mod' && x !== res.speakers[i - 1]) cur = x; so[i] = cur; });
score(so, 'start-only');
