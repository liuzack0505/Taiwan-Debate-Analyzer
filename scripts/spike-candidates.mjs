// 實驗：用真的模型試「找出候選人」。用法：
//   node --env-file=.env scripts/spike-candidates.mjs <videoId> <cues.json> [tier1|tier2|both]
import { readFileSync } from 'node:fs';
import { identifyCandidates } from '../lib/speakers.js';
import { getVideoMeta } from '../lib/videometa.js';

const [videoId, cuesFile, which = 'both'] = process.argv.slice(2);
const cues = JSON.parse(readFileSync(cuesFile, 'utf8'));
const show = (label, r, ms) => console.log(`${label}: ${(ms / 1000).toFixed(1)} s, tier ${r.tier}, moderator ${r.moderator}, candidates ${JSON.stringify(r.candidates)}`);
if (which !== 'tier2') {
  const meta = await getVideoMeta(videoId);
  const t0 = Date.now();
  show('tier 1 (title + description)', await identifyCandidates({ meta, cues: [] }), Date.now() - t0);
}
if (which !== 'tier1') {
  // 沒有 meta，等於貼上的逐字稿
  const t0 = Date.now();
  show('tier 2 (transcript opening only)', await identifyCandidates({ meta: null, cues }), Date.now() - t0);
}
