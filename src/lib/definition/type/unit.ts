// 伺服器和網頁共用的資料形狀（和 data/<uuid>/ 裡存的檔案一致）：單位和分析的結果：單位、標記、回應的連線、討論點。
import type { SpeakerId } from './speaker.ts';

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

/** 一個討論點：一件被爭論的事和談它的單位（依時間），和語言模型給的標題。談兩件事的單位可以在兩個討論點裡 */
export interface Point {
  id: string;
  title: string;
  units: string[];
}
