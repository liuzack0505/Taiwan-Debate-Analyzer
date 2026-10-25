// 量測：把人名放進 Whisper 的 initial prompt，能不能直接讓逐字稿裡的候選人名字寫對。
// 用法：node scripts/spike-whisper-names.mjs <videoId> <baseline-cues.json> <秒數> <名字,名字,…> <輸出.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { transcribeVideo, buildWhisperPrompt } from '../lib/whisper.js';

const [videoId, baselineFile, secs, namesArg, outFile] = process.argv.slice(2);
const names = namesArg.split(',');
const seconds = Number(secs);
const baseline = JSON.parse(readFileSync(baselineFile, 'utf8')).filter((c) => c.start < seconds);
console.log('prompt:', buildWhisperPrompt(names));
const t0 = Date.now();
const r = await transcribeVideo(videoId, { title: '政見', names, maxSeconds: seconds, onProgress: (p) => p.stage === 'transcribe' && process.stderr.write(`\rwhisper ${Math.round((p.done / p.total) * 100)}%`) });
console.error();
console.log('seconds', ((Date.now() - t0) / 1000).toFixed(0), 'cues', r.cues.length, 'baseline cues', baseline.length);
writeFileSync(outFile, JSON.stringify(r.cues));

const CORRECT = names;
const WRONG = ['李靖勇', '王韻如', '奈清德', '耐清德', '同友宜', '活友宜', '何友宜', '賴子齊', '柯兆佩', '李婉玉', '奈青德', '耐先生', '侯又宜', '后友宜'];
const text = (cues) => cues.map((c) => c.text).join('\n');
const count = (t, s) => t.split(s).length - 1;
const report = (label, cues) => {
  const t = text(cues);
  const right = Object.fromEntries(CORRECT.map((n) => [n, count(t, n)]));
  const wrong = Object.fromEntries(WRONG.map((n) => [n, count(t, n)]).filter(([, c]) => c));
  // 寬鬆指標：含「友宜／清德／文哲」片段的次數 vs 其中完整正確的次數
  const loose = ['友宜', '清德', '文哲'].reduce((n, s) => n + count(t, s), 0);
  const exact = ['侯友宜', '賴清德', '柯文哲'].reduce((n, s) => n + count(t, s), 0);
  console.log(label, JSON.stringify({ right, wrong, candidateMentions: loose, exactCandidateNames: exact }));
};
report('baseline(no names):', baseline);
report('with names       :', r.cues);
