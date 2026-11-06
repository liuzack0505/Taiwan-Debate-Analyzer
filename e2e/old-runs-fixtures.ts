// 舊格式的分析紀錄（測試和新舊網頁比較用）：貼上的逐字稿＋舊的模型切分＋第 1 版、YouTube 字幕＋第 2 版、
// Whisper＋還沒分析、雲端辨識＋第 3 版、範例資料。writeOldRuns(dataDir) 寫出資料夾，回傳每筆預期的標記句數
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildSentences, marksFromSpeakers, segmentsFromMarks } from '../src/lib/shared/segment.ts';
import type { Cue } from '../src/lib/shared/types.ts';

export const sample = JSON.parse(readFileSync(path.join(process.cwd(), 'static/sample.json'), 'utf8')) as { cues: Cue[]; candidates: { name: string; number?: number }[]; speakers: string[] };
const candidates = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
const noPunct = sample.cues.map((c) => ({ ...c, text: c.text.replace(/[，。？！、；：]/g, '') }));
export const ID = {
  paste: '11111111-1111-4111-8111-111111111111',
  caption: '22222222-2222-4222-8222-222222222222',
  whisper: '33333333-3333-4333-8333-333333333333',
  cloud: '44444444-4444-4444-8444-444444444444',
  sample: '55555555-5555-4555-8555-555555555555',
};
const t0 = '2025-01-01T00:00:00.000Z';
const done = { status: 'done', startedAt: t0, finishedAt: t0 };
const pending = { status: 'pending' };

// 每句候選人的發言都有一個標記結果（輪流四種功能）
function analysisFor(cues: Cue[], speakers: string[], extra: Record<string, unknown> = {}, version = 1, opts: Record<string, unknown> = {}) {
  const sents = buildSentences(cues, speakers, { version, ...opts });
  const fns = ['acclaim', 'attack', 'defense', 'other'];
  const labels = sents
    .filter((s) => s.speaker.startsWith('c'))
    .map((s, k) => [s.id, { id: s.id, function: fns[k % 4], functionConfidence: 0.8, functionProbs: {}, topic: 'policy', topicConfidence: 0.8, target: k % 4 === 1 ? 'c2' : 'none', targetConfidence: 0.8, defenseType: k % 4 === 2 ? 'denial' : 'not_defense', defenseConfidence: 0.8, hasEvidence: 0.3, isPromise: 0.1 }]); // 舊版的兩個數字：讀的時候不用
  return { candidates, labels, links: [], overrides: [], meta: { mode: 'jev', model: 'jev-1.14.0', tokens: 1000, at: t0 }, complete: true, fingerprint: 'old', ...extra, n: labels.length };
}

function write(dataDir: string, id: string, run: object, files: Record<string, object | null>) {
  const dir = path.join(dataDir, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ version: 1, id, createdAt: t0, updatedAt: t0, ...run }));
  for (const [name, data] of Object.entries(files)) if (data) writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(data));
}

export function writeOldRuns(dataDir: string): Record<string, number> {
  const expected: Record<string, number> = {};
  const marks = marksFromSpeakers(sample.speakers);
  const manual = (cues: Cue[]) => ({ manual: true, tier: 1, candidates, moderator: null, marks, segments: segmentsFromMarks(marks, candidates, cues), speakers: sample.speakers, corrections: [], trimmedSeconds: 0, usedMeta: true, meta: null });

  // 1. 貼上的逐字稿：舊的模型切分（沒有 marks，有人名校正），分析沒有 units（第 1 版）
  const llmSplit = { model: 'some/llm', tier: 2, candidates, moderator: null, segments: segmentsFromMarks(marks, candidates, sample.cues), speakers: sample.speakers, corrections: [{ from: '林志民', to: '林志明', count: 1 }], trimmedSeconds: 0, usedMeta: false, meta: null };
  const a1 = analysisFor(sample.cues, sample.speakers);
  expected.paste = a1.n;
  write(dataDir, ID.paste, { source: { kind: 'paste', title: '貼上的逐字稿' }, candidates, stages: { transcript: done, speakers: done, units: done, analysis: done, summary: pending } }, {
    transcript: { title: '貼上的逐字稿', lang: null, auto: null, via: null, cues: sample.cues },
    speakers: llmSplit,
    analysis: a1,
  });

  // 2. YouTube 自動字幕（沒有標點），第 2 版句子單位（Jev 的句尾機率和預測標點）
  const ends = noPunct.map((_, i) => (i % 3 === 2 ? 0.9 : 0.2));
  const pmarks = noPunct.map((_, i) => (i % 3 === 2 ? '。' : '，'));
  const a2 = analysisFor(noPunct, sample.speakers, { units: 2, ends, marks: pmarks }, 2, { ends, marks: pmarks });
  expected.caption = a2.n;
  write(dataDir, ID.caption, { source: { kind: 'youtube', url: 'https://www.youtube.com/watch?v=abcdefghijk', videoId: 'abcdefghijk', title: '字幕的發表會' }, candidates, stages: { transcript: done, speakers: done, units: done, analysis: done, summary: pending } }, {
    transcript: { videoId: 'abcdefghijk', title: '字幕的發表會', lang: 'zh-TW', auto: true, cues: noPunct },
    speakers: manual(noPunct),
    analysis: a2,
  });

  // 3. 本機語音轉文字（Whisper），講者標好了、還沒分析
  write(dataDir, ID.whisper, { source: { kind: 'youtube', videoId: 'abcdefghijk', title: '語音轉文字的發表會' }, candidates, stages: { transcript: done, speakers: done, units: pending, analysis: pending, summary: pending } }, {
    transcript: { videoId: 'abcdefghijk', title: '語音轉文字的發表會', lang: 'zh', auto: true, via: 'whisper', cues: noPunct },
    speakers: manual(noPunct),
  });

  // 4. 雲端辨識，第 3 版句子單位；有一筆舊版的「具體證據」修正（讀的時候丟掉）
  const firstCand = buildSentences(sample.cues, sample.speakers, { version: 3 }).find((s) => s.speaker.startsWith('c'))!.id;
  const a3 = analysisFor(sample.cues, sample.speakers, { units: 3, edits: { [firstCand]: { hasEvidence: true, topic: 'character' } } }, 3);
  expected.cloud = a3.n;
  write(dataDir, ID.cloud, { source: { kind: 'youtube', videoId: 'abcdefghijk', title: '雲端辨識的發表會', confirmed: true }, candidates, stages: { transcript: done, speakers: done, units: done, analysis: done, summary: pending } }, {
    transcript: { videoId: 'abcdefghijk', title: '雲端辨識的發表會', lang: 'zh', auto: true, via: 'cloud', cues: sample.cues },
    speakers: manual(sample.cues),
    analysis: a3,
  });

  // 5. 範例資料（自帶講者，不能改）
  write(dataDir, ID.sample, { source: { kind: 'sample', title: '範例' }, candidates, stages: { transcript: done, speakers: done, units: pending, analysis: pending, summary: pending } }, {
    transcript: { title: '範例', cues: sample.cues },
    speakers: { model: 'sample', tier: null, candidates, moderator: null, segments: [], speakers: sample.speakers, corrections: [], trimmedSeconds: 0, usedMeta: false, meta: null },
  });
  return expected;
}
