// 測試用：在一個資料夾裡寫出 examples（索引 + 資料包），給公開網站的建置和端對端測試用。內容是虛構的三位候選人
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildBundle, type Bundle } from '../../src/lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile } from '../../src/lib/shared/types.ts';

// 第一筆：現在的格式（沒有分析提問與交叉詰問）；第二筆：第 1 版的舊格式（有具體證據和承諾的旗標）；第三筆：有交鋒的第 2 版
export const FIXTURE_IDS = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }, { id: 'c3', number: 3, name: '張建國' }];

const lines: [string, string, string, string, Partial<Label>?][] = [
  // [speaker, text, function, topic, label extras]
  ['mod', '各位鄉親大家好，歡迎收看政見發表會。', 'other', 'none'],
  ['c1', '過去四年我們把捷運綠線推到動工。', 'acclaim', 'policy', {}],
  ['c1', '我任內新增了十二所公共托育中心。', 'acclaim', 'policy', {}],
  ['c2', '市府只會辦煙火活動，卻讓工程一再延宕。', 'attack', 'policy', { target: 'c1' }],
  ['c1', '陳候選人說我們預算超支，那是不實的指控。', 'defense', 'policy', { defenseType: 'denial' }],
  ['c2', '我會成立市政透明平台，每一筆採購都公開。', 'acclaim', 'policy', {}],
  ['c2', '捷運綠線的預算超支了三成。', 'attack', 'policy', { target: 'c1' }],
  ['c3', '我會在港區設置青年創業基地。', 'acclaim', 'policy', {}],
  ['c3', '政府的海堤補強一直沒有完成。', 'attack', 'policy', { target: 'other_actor' }],
  ['c1', '我會再增加十二所托育中心。', 'acclaim', 'policy', {}],
];

export function fixtureBundle(id: string, title: string): Bundle {
  const sentences: Sentence[] = lines.map(([speaker, text], i) => ({ id: `s${i}`, idx: i, speaker, start: i * 20 + 5, end: i * 20 + 15, text, cue: i }));
  const labels: [string, Label][] = lines
    .map(([speaker, , fn, topic, extra], i): [string, Label] | null =>
      speaker === 'mod' ? null : [`s${i}`, { id: `s${i}`, function: fn, functionConfidence: 0.9, functionProbs: {}, topic, topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, ...extra }]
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

// 第 1 版的舊資料包：一樣的內容，標記多了具體證據和承諾兩個旗標，沒有言語行為
export function fixtureBundleV1(id: string, title: string): Bundle {
  const b = fixtureBundle(id, title);
  const labels = Object.fromEntries(Object.entries(b.labels).map(([k, l]) => [k, { ...l, hasEvidence: k === 's1', isPromise: k === 's9' }]));
  return { ...b, version: 1, labels } as unknown as Bundle;
}

// 有交鋒的第 2 版：申論、媒體提問（兩位候選人回答，分岔）、交叉詰問（追問），還有一個跨段落的回應
const exLines: [string, string, string, Partial<Label>?][] = [
  ['mod', '各位鄉親大家好，歡迎收看政見發表會。', 'other'],
  ['c1', '過去四年我們把捷運綠線推到動工。', 'acclaim', { speechAct: 'assertion' }],
  ['c2', '市府只會辦煙火活動，卻讓工程一再延宕。', 'attack', { target: 'c1', speechAct: 'assertion' }],
  ['mod', '請問兩位候選人，怎麼改善大家的通勤？', 'other'],
  ['c1', '我會把捷運綠線延伸到港區。', 'acclaim', { speechAct: 'assertion' }],
  ['c2', '我先回應剛剛的質疑，市府的工程延宕是事實。', 'attack', { target: 'c1', speechAct: 'assertion' }],
  ['c1', '煙火活動的預算和工程無關，那是不實的指控。', 'defense', { defenseType: 'denial', speechAct: 'assertion' }],
  ['c2', '你剛剛說的延伸計畫，請問預算有多少？', 'attack', { target: 'c1', speechAct: 'question' }],
  ['c1', '預算已經編列在明年。', 'acclaim', { speechAct: 'assertion' }],
  ['c2', '這個回答沒有說是多少錢。', 'attack', { target: 'c1', speechAct: 'assertion' }],
];
export function fixtureBundleExchanges(id: string, title: string): Bundle {
  const sentences: Sentence[] = exLines.map(([speaker, text], i) => ({ id: `s${i}`, idx: i, speaker, start: i * 20 + 5, end: i * 20 + 15, text, cue: i }));
  const labels: [string, Label][] = exLines
    .map(([speaker, , fn, extra], i): [string, Label] | null =>
      speaker === 'mod' ? null : [`s${i}`, { id: `s${i}`, function: fn, functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, ...extra }]
    )
    .filter((x): x is [string, Label] => x !== null);
  const replies: [string, string | null][] = [['s1', null], ['s2', null], ['s4', 's3'], ['s5', 's3'], ['s6', 's2'], ['s7', 's4'], ['s8', 's7'], ['s9', 's8']];
  return buildBundle({
    id,
    title,
    videoId: 'Uu0abOLw5bs',
    candidates: candidates.slice(0, 2),
    sentences,
    labels,
    links: [['s6', 's2']],
    replies,
    judgments: [['s3:c1', { answered: 'reply', nonReply: null }], ['s3:c2', { answered: 'none', nonReply: 'political_point' }], ['s7:c1', { answered: 'none', nonReply: 'incomplete_reply' }]],
    followUps: [['s9', { kind: 'challenges' }]],
    sections: [{ from: 0, to: 2, kind: 'statement' }, { from: 3, to: 5, kind: 'question' }, { from: 6, to: 9, kind: 'cross' }],
  });
}

// 三筆：發佈日期依序往前（第一筆最新）
export function writeExamples(dir = path.join(mkdtempSync(path.join(tmpdir(), 'debate-examples-fixture-')), 'examples')): string {
  mkdirSync(dir, { recursive: true });
  const titles = ['新港市長候選人電視政見發表會', '鄉長補選政見發表會', '市長候選人辯論會'];
  const make = [fixtureBundle, fixtureBundleV1, fixtureBundleExchanges];
  const entries = FIXTURE_IDS.map((id, i) => {
    const b = make[i](id, titles[i]);
    writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(b));
    return { id, title: b.title, videoId: b.videoId, candidates: b.candidates.map((c) => c.name), duration: b.duration, publishedAt: `2026-10-${29 - i}T00:00:00.000Z`, hash: 'x' };
  });
  writeFileSync(path.join(dir, 'index.json'), JSON.stringify(entries));
  return dir;
}
