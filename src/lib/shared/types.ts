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

/** 說話者辨識的一段（雲端轉錄）：時間是影片裡的秒數；voice 是這段音訊裡的說話者編號，只在同一個 piece（音訊段）裡有意義，每一段重新編號 */
export interface VoiceSegment {
  piece: number;
  voice: number;
  start: number;
  end: number;
  text: string;
}

/** 講者 id：'mod'（主持人）、'other'（其他）、'skip'（只用在標記）或候選人 id（c1、c2…） */
export type SpeakerId = string;

/** 換人點：從第 cue 句開始是 speaker。suggested 表示由影片說明的時間表或說話者辨識建議 */
export interface Mark {
  cue: number;
  speaker: SpeakerId;
  suggested?: boolean;
  /** 說話者辨識建議的換人點，但規則找不到是誰：要使用者選講者（只和 suggested 一起出現） */
  unknown?: boolean;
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

/** 一個句子單位：同一位講者的一個或多個 cue。cue 是第一個 cue 的索引 */
export interface Sentence {
  id: string;
  idx: number;
  speaker: SpeakerId;
  start: number;
  end: number;
  text: string;
  cue: number;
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
  /** 複查模型重選過的欄位：欄位名 → Jev 原本的答案（有這個鍵就是問過了，選的答案一樣也算）。欄位本身放最後的答案，信心是 Jev 的 */
  recheck?: Partial<Record<RecheckField, string>>;
}
/** 分類裡可以複查的四個欄位 */
export type RecheckField = 'function' | 'topic' | 'target' | 'defenseType';

/** 一條回應的連線：這個單位對著 unit 說話；spans 是 unit 的文字裡被回應的那幾句（字元位置 [開始, 結束)），空的是整個單位 */
export interface ReplyLink {
  unit: string;
  spans: [number, number][];
}
/** 分析存的連線（每個單位一筆）。asks：要在場的另一方回答一件事；replies：它對著先前別人說的哪些話說；
 * setup：它在為自己這一輪後面的哪個單位鋪陳 */
export interface UnitLink {
  asks?: boolean;
  replies?: ReplyLink[];
  setup?: string;
}

export type StageName = 'transcript' | 'speakers' | 'units' | 'analysis' | 'summary';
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

/** 一個討論點：一件被爭論的事和談它的單位（依時間），和語言模型給的標題。談兩件事的單位可以在兩個討論點裡 */
export interface Point {
  id: string;
  title: string;
  units: string[];
}

/** 政見摘要裡的一項具體主張：text 是一句話，sentenceIds 是它依據的句子（候選人的政見句子） */
export interface SummaryIdea {
  text: string;
  sentenceIds: string[];
}

/** 一個政見方向（每位候選人最多三個），底下有幾項更具體的主張 */
export interface SummaryDirection {
  title: string;
  ideas: SummaryIdea[];
}

/** 一位候選人的摘要。inputIds 是做這份摘要時送出的句子（用來判斷摘要是否過時）；error 有值代表這位候選人失敗 */
export interface SummaryCandidate {
  id: string;
  inputIds: string[];
  truncated?: true;
  directions: SummaryDirection[];
  error?: string;
}

/** summary.json */
export interface SummaryFile {
  model: string;
  at: string;
  candidates: SummaryCandidate[];
  /** 這份摘要的語言模型請求花費合計（美元；接續時加上留下的） */
  modelCost?: number;
}
