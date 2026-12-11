import type { SpeakerId } from './speaker.ts';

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

export type RecheckField = 'function' | 'topic' | 'target' | 'defenseType';

/** spans 是 unit 的文字裡被回應的那幾句（字元位置 [開始, 結束)），空的是整個單位 */
export interface ReplyLink {
  unit: string;
  spans: [number, number][];
}

export interface UnitLink {
  asks?: boolean;
  replies?: ReplyLink[];
  setup?: string;
}

/** 談兩件事的單位可以在兩個討論點裡 */
export interface Point {
  id: string;
  title: string;
  units: string[];
}
