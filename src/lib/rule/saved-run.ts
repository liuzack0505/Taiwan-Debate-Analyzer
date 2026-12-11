// 一筆分析存在磁碟上的五個檔案（data/runs/<uuid>/*.json）的形狀，和從這些檔案算出來的東西。
// 伺服器和網頁共用：只算、不讀寫檔案（讀寫、鎖都在 server/runs.ts）。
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

/** transcript.json：轉錄的結果 */
export interface TranscriptFile {
  videoId?: string;
  title?: string | null;
  lang?: string;
  auto?: boolean;
  via?: string;
  cues: Cue[];
  /** 說話者辨識的段落（雲端轉錄才有） */
  voices?: VoiceSegment[];
}

/** speakers.json：候選人、使用者標的換人點，和從換人點算出的每個 cue 的講者與段落（範例資料也是這個形狀） */
export interface SpeakersFile {
  manual?: true;
  /** 範例資料是 'sample' */
  model?: string;
  tier: number | null;
  candidates: Candidate[];
  moderator: string | null;
  marks: Mark[];
  segments: Segment[];
  speakers: SpeakerId[];
  /** 使用者確認過的段落（申論、提問、交叉詰問）；沒有就是整份一段申論 */
  sections?: Section[];
  trimmedSeconds: number;
  usedMeta: boolean;
  meta: { title: string; description: string } | null;
  /** 找候選人、講者模型（含之後的重新建議）的語言模型請求花費合計（美元） */
  modelCost?: number;
}

/** 一次分析用的設定：開始時從設定頁讀一次、存在 analysis.json，做到一半（或接續時）都用同一份 */
export interface AnalysisSettings {
  jevModel: string;
  concurrency: number;
  batch: number;
  contextBefore: number;
  contextAfter: number;
  minUnitChars: number;
  /** 找交鋒、整理討論點的模型；null 是模擬（模擬模式或沒有 OpenRouter 金鑰） */
  exchangeModel: string | null;
  exchangeConcurrency: number;
  /** 信心門檻（0 到 1）：Jev 的信心低於它的答案交給複查模型重選；開始時讀一次 */
  lowConfidence: number;
  /** 複查低信心的模型；null 是不複查（模擬模式或沒有 OpenRouter 金鑰） */
  recheckModel: string | null;
}

/** 找連線時，重問之後還是沒通過檢查的一輪：第幾輪（整場的輪次，從 1 算）、說話者、連線因此不完整的單位 */
export interface FailedTurn {
  turn: number;
  speaker: string;
  units: string[];
}

/** 這份分析的單位是怎麼切的（切分單位那一步）：問了幾輪、幾輪用了規則的切法、模型 */
export interface UnitSplitInfo {
  turns: number;
  fallback: number;
  model: string | null;
}

export interface AnalysisMeta {
  /** 分類用的服務（jev、mock…） */
  mode: string;
  model?: string;
  tokens: number;
  at?: string;
  exchangeModel: string | null;
  /** 語言模型請求的花費合計（美元） */
  modelCost: number;
  exchangeFailed: FailedTurn[];
}

/** analysis.json：分類、使用者的修正、交鋒的連線和討論點 */
export interface AnalysisFile {
  labels: [string, Label][];
  /** 使用者改的類別（單位 → 類別） */
  overrides: [string, string][];
  /** 使用者改的細節；模型原本的答案在 labels */
  edits: Record<string, LabelEdit>;
  meta: AnalysisMeta;
  /** false：只有部分結果（取消、失敗或被中斷） */
  complete: boolean;
  /** 分類時的單位（編號、講者、文字）：接續和只重做交鋒時要對得上 */
  fingerprint: string;
  settings: AnalysisSettings;
  /** 每個單位開頭的 cue 編號 */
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

/** 一筆分析：run.json、對照逐字稿，和已經存在的各步驟結果檔（沒有就是 null） */
export type SavedRun = { run: Run; reference: string | null } & { [S in StageName]: StageFiles[S] | null };

/** 略過的 cue 加上標記，每個 cue 的講者（略過的一律是 'trimmed'：不是候選人，不會被分類） */
export function speakerCues(
  transcript: Pick<TranscriptFile, 'cues'>,
  speakers: Pick<SpeakersFile, 'speakers' | 'segments'>,
): { cues: Cue[]; who: SpeakerId[] } {
  const cues = markTrimmed(transcript.cues, speakers.segments || []);
  const who = speakers.speakers.map((sp, i) => (cues[i]?.trimmed ? 'trimmed' : sp));
  return { cues, who };
}

/** 一份分析的單位（第 4 版）：groups 是每個單位開頭的 cue 編號，minChars 是短句併入鄰句的字數。
 *  分析開始時（還沒有存好的分析）和讀存好的分析（unitsAsAnalysed）都用這一支 */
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

/** 存好的分析的單位：和分析分類時的一模一樣（編號、講者、文字） */
export function unitsAsAnalysed(saved: {
  transcript: Pick<TranscriptFile, 'cues'>;
  speakers: Pick<SpeakersFile, 'speakers' | 'segments'>;
  analysis: Pick<AnalysisFile, 'groups' | 'settings'>;
}): Sentence[] {
  const { cues, who } = speakerCues(saved.transcript, saved.speakers);
  return analysedUnits({ cues, who, groups: saved.analysis.groups, minChars: saved.analysis.settings.minUnitChars });
}

/** 使用者改過之後的分類：labels 套上改的細節，fn 是單位的有效類別（改過的類別優先） */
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

/** 分析做完、而且是完整的（摘要和發佈只接受這種）；不然是 null */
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
