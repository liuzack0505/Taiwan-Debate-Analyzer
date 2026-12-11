// 公開網站用的資料包（bundle）：一筆分析裡，公開頁面會顯示的東西，其他都不放。
// 不放：對照逐字稿、來源網址、影片說明、模型的機率、模型名稱。類別是使用者手動修正過的（eff）。
// 信心數字只放卡片要的：類別和主題的信心，而且只在顯示的值是模型自己的答案時（sure）。
// 純函式：伺服器（發佈）和測試用同一支；句子由呼叫的人用分析同一支 buildSentences 建好再傳進來
import type { Section } from './exchanges.ts';
import type { LabelEdits } from './label-edits.ts';
import { effectiveLabels, unitsAsAnalysed, type AnalysedRun } from './saved-run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Point, Sentence, UnitLink } from '#lib/definition/type/unit.ts';

// 第 5 版：每個單位的連線（links：對著哪些單位的哪幾句說、有沒有要對方回答、為哪個單位鋪陳）；
// 討論線的圖、攻擊的回應都由公開網站從連線算（和 app 同一支）。
// 拿掉了回答的判斷（judgments）和反應的種類（reactions）。
// 第 6 版：每個單位的類別和主題多了 sure（探索頁的卡片顯示信心、有沒有複查過）
export const BUNDLE_VERSION = 6;

/** 卡片上一欄寫什麼：conf 是 Jev 對顯示的值的信心（複查換了答案就沒有）；rechecked 是複查模型看過。使用者改過的欄位兩個都沒有 */
export interface BundleSure {
  conf?: number;
  rechecked?: true;
}

export interface BundleLabel {
  function: string;
  topic: string;
  target: string;
  defenseType: string;
  /** 類別和主題在卡片上的信心和複查（沒有要寫的就不放） */
  sure?: { function?: BundleSure; topic?: BundleSure };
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
  /** 分析過交鋒時才有（sections、links、points）。段落的 from、to 是 sentences 裡的位置（不是 cue 編號：資料包沒有 cue） */
  sections?: Section[];
  /** 單位的連線（有連線或要對方回答的單位）：它對著哪些單位的哪幾句說、有沒有要對方回答、在為哪個單位鋪陳 */
  links?: Record<string, UnitLink>;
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

// 一欄的 sure：使用者改過（值和模型的不一樣）就沒有；複查過就標出來，沒換答案才有信心；沒複查就是信心
function sureOf(l: Label, field: 'function' | 'topic', user: string | undefined): BundleSure | undefined {
  if (user !== undefined && user !== l[field]) return undefined;
  const conf = field === 'function' ? l.functionConfidence : l.topicConfidence;
  const asked = l.recheck?.[field];
  const out: BundleSure = {};
  if (typeof conf === 'number' && (asked === undefined || asked === l[field]))
    out.conf = Math.round(conf * 1000) / 1000;
  if (asked !== undefined) out.rechecked = true;
  return out.conf !== undefined || out.rechecked ? out : undefined;
}

export function buildBundle(input: BundleInput): Bundle {
  const labels: Record<string, BundleLabel> = {};
  const known = new Set(input.sentences.map((s) => s.id));
  // 連線：只放資料包裡有的單位、有內容的；指到的單位也只留資料包裡有的
  const links: Record<string, UnitLink> = {};
  let exchanges = false;
  for (const [id, r] of input.links ?? []) {
    exchanges = true;
    if (!known.has(id)) continue;
    const replies = (r.replies ?? [])
      .filter((t) => known.has(t.unit))
      .map((t) => ({ unit: t.unit, spans: (t.spans ?? []).map(([a, b]) => [a, b] as [number, number]) }));
    const setup = r.setup && known.has(r.setup) ? r.setup : undefined;
    if (r.asks === true || replies.length || setup)
      links[id] = {
        ...(r.asks === true ? { asks: true } : {}),
        ...(replies.length ? { replies } : {}),
        ...(setup ? { setup } : {}),
      };
  }
  const raw = new Map(input.labels);
  const eff = effectiveLabels({ labels: raw, overrides: input.overrides, edits: input.edits });
  for (const [id, l] of eff.labels) {
    const m = raw.get(id)!;
    const fn = sureOf(m, 'function', eff.overrides.get(id));
    const topic = sureOf(m, 'topic', input.edits?.[id]?.topic);
    labels[id] = {
      function: eff.fn(id)!,
      topic: l.topic,
      target: l.target,
      defenseType: l.defenseType,
      ...(fn || topic ? { sure: { ...(fn ? { function: fn } : {}), ...(topic ? { topic } : {}) } } : {}),
    };
  }
  const sentences = input.sentences.map((s) => ({
    id: s.id,
    start: s.start,
    end: s.end,
    speaker: s.speaker,
    text: s.text,
  }));
  const summary: BundleSummary | null = input.summary
    ? {
        candidates: input.summary.candidates
          .filter((c) => !c.error && c.directions.length)
          .map((c) => ({
            id: c.id,
            directions: c.directions.map((d) => ({
              title: d.title,
              ideas: d.ideas.map((i) => ({ text: i.text, sentenceIds: [...i.sentenceIds] })),
            })),
          })),
      }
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
    ...(exchanges ? { sections: unitSections(input.sections ?? [], input.sentences), links } : {}),
    ...(exchanges && input.points
      ? {
          points: input.points
            .map((p) => ({ id: p.id, title: p.title, units: p.units.filter((u) => known.has(u)) }))
            .filter((p) => p.units.length),
        }
      : {}),
  };
}

/** 一筆做完的分析 → 它的資料包（發佈和「和發佈的一樣嗎」都用這一支；略過的內容不放） */
export function runBundle(id: string, got: AnalysedRun): Bundle {
  const a = got.analysis;
  return buildBundle({
    id,
    title: got.run.source.title || got.transcript.title || '分析',
    videoId: got.transcript.videoId ?? got.run.source.videoId,
    candidates: got.speakers.candidates || [],
    sentences: unitsAsAnalysed(got).filter((s) => s.speaker !== 'trimmed'),
    labels: a.labels,
    overrides: a.overrides,
    edits: a.edits,
    summary: got.run.stages.summary?.status === 'done' ? got.summary : null,
    links: a.links,
    points: a.points ?? null,
    sections: got.speakers.sections ?? null,
  });
}
