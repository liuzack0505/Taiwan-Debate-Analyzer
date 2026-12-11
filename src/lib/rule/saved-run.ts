// 單位的編號是位置（s0、s1…）：分類、修正、連線、討論點、摘要的出處都靠「重建出來的單位一模一樣」，所以單位只在這裡算
import { buildSentences, CURRENT_UNITS, markTrimmed } from './segment.ts';
import { withEdits, type LabelEdit } from './label-edits.ts';
import type { Section } from './exchanges.ts';
import type { UnitsFile } from './units.ts';
import type { Cue, VoiceSegment } from '#lib/definition/type/cue.ts';
import type { Run, StageName } from '#lib/definition/type/run.ts';
import type { Candidate, Mark, Segment, SpeakerId } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Point, Sentence, UnitLink } from '#lib/definition/type/unit.ts';

export type { UnitsFile };

export interface TranscriptFile {
  videoId?: string;
  title?: string | null;
  lang?: string;
  auto?: boolean;
  via?: string;
  cues: Cue[];
  voices?: VoiceSegment[];
}

export interface SpeakersFile {
  manual?: true;
  model?: string;
  tier: number | null;
  candidates: Candidate[];
  moderator: string | null;
  marks: Mark[];
  segments: Segment[];
  speakers: SpeakerId[];
  sections?: Section[];
  trimmedSeconds: number;
  usedMeta: boolean;
  meta: { title: string; description: string } | null;
  modelCost?: number;
}

/** 開始時從設定頁讀一次、存在 analysis.json，做到一半（或接續時）都用同一份 */
export interface AnalysisSettings {
  jevModel: string;
  concurrency: number;
  batch: number;
  contextBefore: number;
  contextAfter: number;
  minUnitChars: number;
  exchangeModel: string | null;
  exchangeConcurrency: number;
  lowConfidence: number;
  recheckModel: string | null;
}

export interface FailedTurn {
  turn: number;
  speaker: string;
  units: string[];
}

export interface UnitSplitInfo {
  turns: number;
  fallback: number;
  model: string | null;
}

export interface AnalysisMeta {
  mode: string;
  model?: string;
  tokens: number;
  at?: string;
  exchangeModel: string | null;
  modelCost: number;
  exchangeFailed: FailedTurn[];
}

export interface AnalysisFile {
  labels: [string, Label][];
  overrides: [string, string][];
  edits: Record<string, LabelEdit>;
  meta: AnalysisMeta;
  complete: boolean;
  /** 分類時的單位（編號、講者、文字）：接續和只重做交鋒時要對得上 */
  fingerprint: string;
  settings: AnalysisSettings;
  groups: number[];
  split?: UnitSplitInfo;
  links: [string, UnitLink][];
  /** 討論點；有這個欄位（空的也算）就是整理過了 */
  points?: Point[];
}

export interface StageFiles {
  transcript: TranscriptFile;
  speakers: SpeakersFile;
  units: UnitsFile;
  analysis: AnalysisFile;
  summary: SummaryFile;
}

export type SavedRun = { run: Run; reference: string | null } & { [S in StageName]: StageFiles[S] | null };

/** 每個 cue 的講者（略過的一律是 'trimmed'：不是候選人，不會被分類） */
export function speakerCues(
  transcript: Pick<TranscriptFile, 'cues'>,
  speakers: Pick<SpeakersFile, 'speakers' | 'segments'>,
): { cues: Cue[]; who: SpeakerId[] } {
  const cues = markTrimmed(transcript.cues, speakers.segments || []);
  const who = speakers.speakers.map((sp, i) => (cues[i]?.trimmed ? 'trimmed' : sp));
  return { cues, who };
}

export function analysedUnits({
  cues,
  who,
  groups,
  minChars,
}: {
  cues: Cue[];
  who: SpeakerId[];
  groups?: number[];
  minChars?: number;
}): Sentence[] {
  return buildSentences(cues, who, { version: CURRENT_UNITS, groups, minChars });
}

export function unitsAsAnalysed(saved: {
  transcript: Pick<TranscriptFile, 'cues'>;
  speakers: Pick<SpeakersFile, 'speakers' | 'segments'>;
  analysis: Pick<AnalysisFile, 'groups' | 'settings'>;
}): Sentence[] {
  const { cues, who } = speakerCues(saved.transcript, saved.speakers);
  return analysedUnits({ cues, who, groups: saved.analysis.groups, minChars: saved.analysis.settings.minUnitChars });
}

export function effectiveLabels(a: {
  labels: Iterable<[string, Label]>;
  overrides?: Iterable<[string, string]> | null;
  edits?: Record<string, LabelEdit> | null;
}): { labels: Map<string, Label>; overrides: Map<string, string>; fn: (id: string) => string | undefined } {
  const labels = withEdits(a.labels, a.edits);
  const overrides = new Map(a.overrides ?? []);
  return { labels, overrides, fn: (id) => overrides.get(id) ?? labels.get(id)?.function };
}

export type AnalysedRun = SavedRun & { transcript: TranscriptFile; speakers: SpeakersFile; analysis: AnalysisFile };

export function analysedRun(saved: SavedRun): AnalysedRun | null {
  const a = saved.analysis;
  if (
    saved.run.stages.analysis?.status !== 'done' ||
    !a ||
    a.complete === false ||
    !saved.transcript ||
    !saved.speakers
  )
    return null;
  return saved as AnalysedRun;
}
