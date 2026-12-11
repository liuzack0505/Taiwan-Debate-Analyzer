// 不放：對照逐字稿、來源網址、影片說明、模型的機率、模型名稱。
import type { Section } from './exchanges.ts';
import type { LabelEdits } from './label-edits.ts';
import { effectiveLabels, unitsAsAnalysed, type AnalysedRun } from './saved-run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Point, Sentence, UnitLink } from '#lib/definition/type/unit.ts';

export const BUNDLE_VERSION = 6;

export interface BundleSure {
  conf?: number;
  rechecked?: true;
}

export interface BundleLabel {
  function: string;
  topic: string;
  target: string;
  defenseType: string;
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
  /** 段落的 from、to 是 sentences 裡的位置（不是 cue 編號：資料包沒有 cue） */
  sections?: Section[];
  links?: Record<string, UnitLink>;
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
  edits?: LabelEdits | null;
  summary?: SummaryFile | null;
  links?: Iterable<[string, UnitLink]> | null;
  sections?: Section[] | null;
  points?: Point[] | null;
}

// 公開網站把單位的位置當成 cue 用，段落才對得上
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
