// 公開網站用的資料包（bundle）：一筆分析裡，公開頁面會顯示的東西，其他都不放。
// 不放：對照逐字稿、來源網址、影片說明、信心數字、模型的機率、模型名稱。類別是使用者手動修正過的（eff）。
// 純函式：伺服器（發佈）和測試用同一支；句子由呼叫的人用分析同一支 buildSentences 建好再傳進來
import { effPoints, type Section } from './exchanges.ts';
import { effFollowUp, effJudgment, effParent, withEdits, type JudgmentValue, type LabelEdits } from './label-edits.ts';
import type { Candidate, Label, Point, Sentence, SummaryFile } from './types.ts';

// 第 2 版：加上言語行為、回應哪一個單位、追問的反應、段落、問題對每位候選人的判斷；拿掉具體證據和承諾。
// 防禦對攻擊的配對（links）拿掉了：攻擊的回應從回應哪一個單位（repliesTo）算。
// 討論點（points）：使用者改過之後的，只放兩個單位以上的
export const BUNDLE_VERSION = 2;

export interface BundleLabel {
  function: string;
  topic: string;
  target: string;
  defenseType: string;
  speechAct?: string;
  /** 回應的單位 */
  repliesTo?: string;
  followUp?: string;
}
export interface BundleSentence {
  id: string;
  start: number;
  end: number;
  speaker: string;
  text: string;
}
export interface BundleSummary {
  candidates: { id: string; directions: { title: string; ideas: { text: string; sentenceIds: string[] }[] }[] }[];
}
export interface Bundle {
  version: number;
  id: string;
  title: string;
  videoId: string | null;
  duration: number;
  candidates: { id: string; number: number | null; name: string }[];
  sentences: BundleSentence[];
  labels: Record<string, BundleLabel>;
  summary: BundleSummary | null;
  /** 有回應連結（分析過提問與交叉詰問）時才有。from、to 是 sentences 裡的位置（不是 cue 編號：資料包沒有 cue） */
  sections?: Section[];
  /** 「問題:候選人」→ 回答、隱含回答或沒有回答；沒有回答時的方式 */
  judgments?: Record<string, JudgmentValue>;
  /** 主持人和媒體提問人的單位裡是提問的（有回應連結時才有；連結的種類要用） */
  hostQuestions?: string[];
  /** 討論點（分析整理過才有）：標題和單位（依時間）；一個單位可以在好幾個 */
  points?: Point[];
}

export interface BundleInput {
  id: string;
  title: string;
  videoId?: string | null;
  candidates: Candidate[];
  sentences: Sentence[]; // 句子（略過的內容不要放進來）
  labels: Iterable<[string, Label]>;
  overrides?: Iterable<[string, string]>;
  edits?: LabelEdits | null; // 使用者改的細節（主題、攻擊對象、防禦方式）
  summary?: SummaryFile | null;
  // 第 4 版單位的提問與交叉詰問（模型的結果；使用者的修正在 edits）
  replies?: Iterable<[string, string | null]> | null;
  judgments?: Iterable<[string, JudgmentValue]> | null;
  followUps?: Iterable<[string, { kind: string }]> | null;
  sections?: Section[] | null;
  /** 主持人和媒體單位的作用（question / procedural / context） */
  hostActs?: Iterable<[string, { act: string }]> | null;
  /** 模型整理的討論點（使用者的修正在 edits） */
  points?: Point[] | null;
}

// 段落從 cue 編號換成單位的位置：開頭的 cue 在這一段裡的單位。公開網站把單位的位置當成 cue 用，段落才對得上
function unitSections(sections: Section[], sentences: Sentence[]): Section[] {
  const out: Section[] = [];
  for (const sec of sections) {
    let from = -1;
    let to = -1;
    sentences.forEach((u, i) => {
      if (u.cue < sec.from || u.cue > sec.to) return;
      if (from < 0) from = i;
      to = i;
    });
    if (from >= 0) out.push({ from, to, kind: sec.kind });
  }
  return out;
}

export function buildBundle(input: BundleInput): Bundle {
  const overrides = new Map(input.overrides ?? []);
  const labels: Record<string, BundleLabel> = {};
  const replies = new Map(input.replies ?? []);
  const followUps = new Map(input.followUps ?? []);
  const judgments = new Map(input.judgments ?? []);
  const exchanges = replies.size > 0;
  for (const [id, l] of withEdits(input.labels, input.edits)) {
    const parent = exchanges ? effParent(id, replies, input.edits) : null;
    const fu = exchanges ? effFollowUp(id, followUps, input.edits) : null;
    labels[id] = { function: overrides.get(id) ?? l.function, topic: l.topic, target: l.target, defenseType: l.defenseType, ...(l.speechAct ? { speechAct: l.speechAct } : {}), ...(parent ? { repliesTo: parent } : {}), ...(fu ? { followUp: fu } : {}) };
  }
  // 問題對每位候選人的判斷（模型的，加上使用者自己判斷的）
  const outJudgments: Record<string, JudgmentValue> = {};
  if (exchanges) {
    const keys = new Set([...judgments.keys(), ...Object.keys(input.edits ?? {}).filter((k) => k.includes(':'))]);
    for (const k of keys) {
      const j = effJudgment(k, judgments, input.edits);
      if (j) outJudgments[k] = j;
    }
  }
  const hostActs = new Map(input.hostActs ?? []);
  const hostQuestions = input.sentences.filter((s) => hostActs.get(s.id)?.act === 'question').map((s) => s.id);
  const sentences = input.sentences.map((s) => ({ id: s.id, start: s.start, end: s.end, speaker: s.speaker, text: s.text }));
  const summary: BundleSummary | null = input.summary
    ? { candidates: input.summary.candidates.filter((c) => !c.error && c.directions.length).map((c) => ({ id: c.id, directions: c.directions.map((d) => ({ title: d.title, ideas: d.ideas.map((i) => ({ text: i.text, sentenceIds: [...i.sentenceIds] })) })) })) }
    : null;
  return {
    version: BUNDLE_VERSION,
    id: input.id,
    title: input.title,
    videoId: input.videoId || null,
    duration: Math.round(sentences.at(-1)?.end ?? 0),
    candidates: input.candidates.map((c) => ({ id: c.id, number: c.number ?? null, name: c.name })),
    sentences,
    labels,
    summary: summary && summary.candidates.length ? summary : null,
    ...(exchanges ? { sections: unitSections(input.sections ?? [], input.sentences), judgments: outJudgments, hostQuestions } : {}),
    ...(input.points ? { points: effPoints(input.points, input.edits, input.sentences).filter((p) => p.units.length >= 2) } : {}),
  };
}
