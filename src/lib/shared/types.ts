// 伺服器和網頁共用的資料形狀（和 data/<uuid>/ 裡存的檔案一致）。

/** 逐字稿的一段（秒）。trimmed / trimReason 是略過標記；orig 是人名校正前的文字（舊的紀錄才有） */
export interface Cue {
  start: number;
  end: number;
  text: string;
  trimmed?: boolean;
  trimReason?: string;
  orig?: string;
}

/** 講者 id：'mod'（主持人）、'other'（其他）、'skip'（只用在標記）或候選人 id（c1、c2…） */
export type SpeakerId = string;

/** 換人點：從第 cue 句開始是 speaker。suggested 表示由影片說明的時間表建議 */
export interface Mark {
  cue: number;
  speaker: SpeakerId;
  suggested?: boolean;
}

export interface Candidate {
  id: string;
  number?: number | null;
  name: string;
  label?: string;
  short?: string;
  color?: string;
}

export interface Segment {
  state: number;
  speaker: string; // host / other / candidate_K
  from: number;
  to: number;
  time: { start: number; end: number };
  trimmed: boolean;
  reason: string | null;
  note: string | null;
}

/** 一個句子單位：同一位講者的一個或多個 cue。cue 是第一個 cue 的索引；display 是第 2 版加上預測標點的文字 */
export interface Sentence {
  id: string;
  idx: number;
  speaker: SpeakerId;
  start: number;
  end: number;
  text: string;
  cue: number;
  display?: string;
}

export interface Label {
  id: string;
  function: string;
  functionConfidence: number;
  functionProbs: Record<string, number>;
  topic: string;
  topicConfidence: number;
  target: string;
  targetConfidence: number;
  defenseType: string;
  defenseConfidence: number;
  hasEvidence: number;
  isPromise: number;
}

export type StageName = 'transcript' | 'speakers' | 'analysis';
export type StageStatus = 'pending' | 'running' | 'done' | 'failed';

export interface StageState {
  status: StageStatus;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  /** 只在回應裡出現：進行中步驟的進度（記憶體） */
  progress?: Progress | null;
}

export type SourceKind = 'youtube' | 'paste' | 'sample';

export interface RunSource {
  kind: SourceKind;
  url?: string;
  videoId?: string;
  title?: string;
  confirmed?: boolean;
  reference?: { timestamps: boolean; punctuation: boolean };
}

/** run.json */
export interface Run {
  version: number;
  id: string;
  createdAt: string;
  updatedAt: string;
  source: RunSource;
  candidates: Candidate[];
  moderator?: string;
  stages: Record<StageName, StageState>;
  /** 只在回應裡出現（記憶體裡的進度），不會寫進 run.json */
  progress?: Progress | null;
}

/** 進行中步驟的進度（只在記憶體） */
export interface Progress {
  stage?: string;
  done?: number;
  total?: number;
  [key: string]: unknown;
}
