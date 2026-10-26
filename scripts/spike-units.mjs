// 比較兩種句子單位：第 1 版（標點／長度）和第 2 版（Jev 找句尾）對 Jev 分類信心的影響。
// 用法：node --env-file=.env scripts/spike-units.mjs <runId> [probs.json]
//   probs.json 是第 2 版用的每個 cue 的句尾機率（省略就現問 Jev）。
import { readFileSync } from 'node:fs';
import { buildItems, candidateLabels } from '../lib/analysis.js';
import { classify } from '../lib/jev.js';
import { findEnds } from '../lib/sentence-ends.js';
import { LOW_CONFIDENCE } from '../lib/questions.js';
import { UNIT_CAP, UNIT_MIN } from '../public/segment.js';
import { getRun } from '../lib/runs.js';

const [runId, probsFile] = process.argv.slice(2);
const got = await getRun(runId);
const ends = probsFile ? JSON.parse(readFileSync(probsFile, 'utf8')).map((x) => Math.round(x * 100) / 100) : await findEnds(got.transcript.cues);
const cands = candidateLabels(got.speakers.candidates).map(({ id, number, name, label }) => ({ id, number, name, label }));

async function measure(title, units, capLen) {
  const { items } = buildItems({ transcript: got.transcript, speakers: got.speakers, units, ends: units === 2 ? ends : undefined });
  const res = [];
  for (let i = 0; i < items.length; i += 40) res.push(...(await classify(items.slice(i, i + 40), cands)).results);
  const conf = res.map((r) => r.functionConfidence);
  const lens = items.map((i) => i.text.length).sort((a, b) => a - b);
  const pct = (n) => `${((100 * n) / items.length).toFixed(1)}%`;
  const short = res.filter((r, i) => items[i].text.length < UNIT_MIN);
  console.log(
    `${title}: ${items.length} units, median ${lens[lens.length >> 1]} chars, under ${UNIT_MIN}: ${items.filter((i) => i.text.length < UNIT_MIN).length}, at cap (>=${capLen}): ${pct(items.filter((i) => i.text.length >= capLen).length)}\n` +
      `  avg function confidence ${(conf.reduce((a, b) => a + b, 0) / conf.length).toFixed(3)}, under ${LOW_CONFIDENCE}: ${pct(conf.filter((c) => c < LOW_CONFIDENCE).length)}, labeled other: ${pct(res.filter((r) => r.function === 'other').length)}` +
      (short.length ? `, short units avg ${(short.reduce((a, r) => a + r.functionConfidence, 0) / short.length).toFixed(3)}` : '')
  );
}
await measure('version 1 (punctuation / length)', 1, 93);
await measure('version 2 (Jev sentence ends)', 2, UNIT_CAP);
