// 測試用：在一個資料夾裡寫出 examples（索引 + 資料包），給公開網站的建置和端對端測試用。內容是虛構的三位候選人
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildBundle, type Bundle } from '../../src/lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile } from '../../src/lib/shared/types.ts';

export const FIXTURE_IDS = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }, { id: 'c3', number: 3, name: '張建國' }];

const lines: [string, string, string, string, Partial<Label>?][] = [
  // [speaker, text, function, topic, label extras]
  ['mod', '各位鄉親大家好，歡迎收看政見發表會。', 'other', 'none'],
  ['c1', '過去四年我們把捷運綠線推到動工。', 'acclaim', 'policy', { hasEvidence: 0.9 }],
  ['c1', '我任內新增了十二所公共托育中心。', 'acclaim', 'policy', { hasEvidence: 0.9, isPromise: 0.1 }],
  ['c2', '市府只會辦煙火活動，卻讓工程一再延宕。', 'attack', 'policy', { target: 'c1' }],
  ['c1', '陳候選人說我們預算超支，那是不實的指控。', 'defense', 'policy', { defenseType: 'denial' }],
  ['c2', '我會成立市政透明平台，每一筆採購都公開。', 'acclaim', 'policy', { isPromise: 0.9 }],
  ['c2', '捷運綠線的預算超支了三成。', 'attack', 'policy', { target: 'c1' }],
  ['c3', '我會在港區設置青年創業基地。', 'acclaim', 'policy', { isPromise: 0.9 }],
  ['c3', '政府的海堤補強一直沒有完成。', 'attack', 'policy', { target: 'other_actor' }],
  ['c1', '我會再增加十二所托育中心。', 'acclaim', 'policy', { isPromise: 0.9 }],
];

export function fixtureBundle(id: string, title: string): Bundle {
  const sentences: Sentence[] = lines.map(([speaker, text], i) => ({ id: `s${i}`, idx: i, speaker, start: i * 20 + 5, end: i * 20 + 15, text, cue: i }));
  const labels: [string, Label][] = lines
    .map(([speaker, , fn, topic, extra], i): [string, Label] | null =>
      speaker === 'mod' ? null : [`s${i}`, { id: `s${i}`, function: fn, functionConfidence: 0.9, functionProbs: {}, topic, topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, hasEvidence: 0.2, isPromise: 0.1, ...extra }]
    )
    .filter((x): x is [string, Label] => x !== null);
  const summary: SummaryFile = {
    model: 'm',
    at: 't',
    candidates: [
      { id: 'c1', inputIds: [], directions: [{ title: '交通', ideas: [{ text: '捷運綠線在任內動工', sentenceIds: ['s1'] }] }, { title: '托育', ideas: [{ text: '再增加十二所托育中心', sentenceIds: ['s9'] }] }] },
      { id: 'c2', inputIds: [], directions: [{ title: '市政透明', ideas: [{ text: '採購全部公開', sentenceIds: ['s5'] }] }] },
      { id: 'c3', inputIds: [], directions: [{ title: '產業', ideas: [{ text: '港區青年創業基地', sentenceIds: ['s7'] }] }] },
    ],
  };
  return buildBundle({ id, title, videoId: 'Uu0abOLw5bs', candidates, sentences, labels, links: [['s4', 's3']], summary });
}

// 兩筆：第二筆比較新
export function writeExamples(dir = path.join(mkdtempSync(path.join(tmpdir(), 'debate-examples-fixture-')), 'examples')): string {
  mkdirSync(dir, { recursive: true });
  const titles = ['新港市長候選人電視政見發表會', '鄉長補選政見發表會'];
  const entries = FIXTURE_IDS.map((id, i) => {
    const b = fixtureBundle(id, titles[i]);
    writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(b));
    return { id, title: b.title, videoId: b.videoId, candidates: b.candidates.map((c) => c.name), duration: b.duration, publishedAt: `2026-10-${29 - i}T00:00:00.000Z`, hash: 'x' };
  });
  writeFileSync(path.join(dir, 'index.json'), JSON.stringify(entries));
  return dir;
}
