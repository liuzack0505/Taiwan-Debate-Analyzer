// 公開網站用的資料包（bundle）：一筆分析裡，公開頁面會顯示的東西，其他都不放。
// 不放：對照逐字稿、來源網址、影片說明、信心數字、模型的機率、模型名稱。類別是使用者手動修正過的（eff）。
// 純函式：伺服器（發佈）和測試用同一支；句子由呼叫的人用分析同一支 buildSentences 建好再傳進來
import { withEdits, type LabelEdits } from './label-edits.ts';
import type { Candidate, Label, Sentence, SummaryFile } from './types.ts';

export const BUNDLE_VERSION = 1;

export interface BundleLabel {
  function: string;
  topic: string;
  target: string;
  defenseType: string;
  hasEvidence: boolean;
  isPromise: boolean;
}
export interface BundleSentence {
  id: string;
  start: number;
  end: number;
  speaker: string;
  text: string;
  display?: string;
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
  links: Record<string, string>;
  summary: BundleSummary | null;
}

export interface BundleInput {
  id: string;
  title: string;
  videoId?: string | null;
  candidates: Candidate[];
  sentences: Sentence[]; // 句子（略過的內容不要放進來）
  labels: Iterable<[string, Label]>;
  overrides?: Iterable<[string, string]>;
  edits?: LabelEdits | null; // 使用者改的細節（主題、攻擊對象、防禦方式、證據）
  links?: Iterable<[string, string]>;
  summary?: SummaryFile | null;
}

// 和網頁統計用的門檻一樣
const EVIDENCE = 0.5;
const PROMISE = 0.6;

export function buildBundle(input: BundleInput): Bundle {
  const overrides = new Map(input.overrides ?? []);
  const labels: Record<string, BundleLabel> = {};
  for (const [id, l] of withEdits(input.labels, input.edits)) {
    labels[id] = { function: overrides.get(id) ?? l.function, topic: l.topic, target: l.target, defenseType: l.defenseType, hasEvidence: l.hasEvidence > EVIDENCE, isPromise: l.isPromise > PROMISE };
  }
  const links: Record<string, string> = {};
  for (const [reply, attack] of input.links ?? []) links[reply] = attack;
  const sentences = input.sentences.map((s) => ({ id: s.id, start: s.start, end: s.end, speaker: s.speaker, text: s.text, ...(s.display && s.display !== s.text ? { display: s.display } : {}) }));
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
    links,
    summary: summary && summary.candidates.length ? summary : null,
  };
}
