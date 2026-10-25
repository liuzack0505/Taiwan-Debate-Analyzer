// 用真的模型量測講者切分與人名校正（需要 OPENROUTER_API_KEY）。
// 用法：OPENROUTER_API_KEY=… node scripts/spike-speakers.mjs [model] [sample|<youtube-id>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { identify, modelName } from '../lib/speakers.js';
import { fetchTranscript } from '../lib/youtube.js';
import { getVideoMeta } from '../lib/videometa.js';

const arg = process.argv[3] || 'sample';
if (process.argv[2]) process.env.OPENROUTER_MODEL = process.argv[2];
const t0 = Date.now();
let cues;
let candidates;
let meta = null;
let truth = null;
if (arg === 'sample') {
  const s = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url)));
  cues = s.cues;
  candidates = s.candidates.map((c, i) => ({ id: `c${i + 1}`, ...c }));
  truth = JSON.parse(readFileSync(new URL('./sample-truth.json', import.meta.url)));
} else {
  // SPIKE_CACHE：存下字幕，換參數重跑時不用再跑一次語音轉文字
  const cache = process.env.SPIKE_CACHE;
  if (cache && existsSync(cache)) cues = JSON.parse(readFileSync(cache, 'utf8'));
  else {
    cues = (await fetchTranscript(arg)).cues;
    if (cache) writeFileSync(cache, JSON.stringify(cues));
  }
  meta = await getVideoMeta(arg);
  // SPIKE_NAMES=侯友宜,賴清德,柯文哲：不給就只有號次（沒有名字，就不會有人名校正）
  const names = (process.env.SPIKE_NAMES || ',,').split(',');
  candidates = names.map((name, i) => ({ id: `c${i + 1}`, number: i + 1, name }));
}
const res = await identify({ cues, candidates, meta, onProgress: () => process.stderr.write('已送出整份逐字稿，等模型回應…') });
console.error();
console.log('model', modelName(), 'cues', cues.length, 'seconds', ((Date.now() - t0) / 1000).toFixed(1));
if (truth) {
  const ok = res.speakers.filter((s, i) => s === truth[i]).length;
  console.log('accuracy', (ok / truth.length).toFixed(4), `${ok}/${truth.length}`);
}
for (const g of res.segments) console.log(`state ${g.state} ${g.speaker}${g.trimmed ? ` TRIMMED(${g.reason})` : ''} cues ${g.from}-${g.to} ${Math.round(g.time.start)}-${Math.round(g.time.end)}s${g.note ? ` | ${g.note}` : ''}`);
console.log('trimmedSeconds', res.trimmedSeconds);
console.log('corrections', JSON.stringify(res.corrections));
