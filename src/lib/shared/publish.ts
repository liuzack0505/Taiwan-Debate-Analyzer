// 公開網站用的資料包（bundle）：一筆分析裡，公開頁面會顯示的東西，其他都不放。
// 不放：對照逐字稿、來源網址、影片說明、信心數字、模型的機率、模型名稱。類別是使用者手動修正過的（eff）。
// 純函式：伺服器（發佈）和測試用同一支；句子由呼叫的人用分析同一支 buildSentences 建好再傳進來
import { exchangeView, type Section } from './exchanges.ts';
import { effJudgment, withEdits, type JudgmentValue, type LabelEdits } from './label-edits.ts';
import type { Candidate, Label, Point, Sentence, SummaryFile, UnitLink } from './types.ts';

// 第 4 版：每個單位的連線（links：對著哪些單位的哪幾句說、有沒有要對方回答、為哪個單位鋪陳）和反應的種類（reactions）；
// 討論線的圖、攻擊的回應都由公開網站從連線算（和 app 同一支）。
// 拿掉了言語行為、回應哪一個單位（repliesTo）、追問（followUp）和主持人的提問（hostQuestions）
export const BUNDLE_VERSION = 4;

export interface BundleLabel {
  function: string;
  topic: string;
  target: string;
  defenseType: string;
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
  /** 分析過交鋒時才有（sections、roles、reactions、judgments）。段落的 from、to 是 sentences 裡的位置（不是 cue 編號：資料包沒有 cue） */
  sections?: Section[];
  /** 單位的連線（有連線或要對方回答的單位）：它對著哪些單位的哪幾句說、有沒有要對方回答、在為哪個單位鋪陳 */
  links?: Record<string, UnitLink>;
  /** 反應的單位 → 接受、質疑或再問一次 */
  reactions?: Record<string, string>;
  /** 「問題:候選人」→ 回答、隱含回答或沒有回答；沒有回答時的方式 */
  judgments?: Record<string, JudgmentValue>;
  /** 討論線（分析整理過才有）：標題和單位（依時間） */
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
  /** 每個單位的連線（分析存的）；沒有或空的就是沒有分析過交鋒 */
  links?: Iterable<[string, UnitLink]> | null;
  /** 模型的判斷；使用者的修正在 edits */
  judgments?: Iterable<[string, JudgmentValue]> | null;
  reactions?: Iterable<[string, { kind: string }]> | null;
  sections?: Section[] | null;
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
  const known = new Set(input.sentences.map((s) => s.id));
  const judgments = new Map(input.judgments ?? []);
  // 連線：只放資料包裡有的單位、有內容的；指到的單位也只留資料包裡有的
  const links: Record<string, UnitLink> = {};
  let exchanges = false;
  for (const [id, r] of input.links ?? []) {
    exchanges = true;
    if (!known.has(id)) continue;
    const replies = (r.replies ?? []).filter((t) => known.has(t.unit)).map((t) => ({ unit: t.unit, spans: (t.spans ?? []).map(([a, b]) => [a, b] as [number, number]) }));
    const setup = r.setup && known.has(r.setup) ? r.setup : undefined;
    if (r.asks === true || replies.length || setup) links[id] = { ...(r.asks === true ? { asks: true } : {}), ...(replies.length ? { replies } : {}), ...(setup ? { setup } : {}) };
  }
  const replyKind = exchangeView(input.sentences, new Map(Object.entries(links))).replyKind;
  for (const [id, l] of withEdits(input.labels, input.edits)) labels[id] = { function: overrides.get(id) ?? l.function, topic: l.topic, target: l.target, defenseType: l.defenseType };
  // 問題對每位候選人的判斷（使用者改過的優先）
  const outJudgments: Record<string, JudgmentValue> = {};
  for (const k of exchanges ? judgments.keys() : []) {
    const j = effJudgment(k, judgments, input.edits);
    if (j) outJudgments[k] = j;
  }
  const reactions: Record<string, string> = {};
  for (const [id, r] of exchanges ? (input.reactions ?? []) : []) if (replyKind(id) === 'reaction') reactions[id] = r.kind;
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
    ...(exchanges ? { sections: unitSections(input.sections ?? [], input.sentences), links, reactions, judgments: outJudgments } : {}),
    ...(exchanges && input.points ? { points: input.points.map((p) => ({ id: p.id, title: p.title, units: p.units.filter((u) => known.has(u)) })).filter((p) => p.units.length) } : {}),
  };
}
