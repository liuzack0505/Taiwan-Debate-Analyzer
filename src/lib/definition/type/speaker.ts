// 伺服器和網頁共用的資料形狀（和 data/<uuid>/ 裡存的檔案一致）：講者：講者編號、換人點、候選人、講者分段。

/** 講者 id：'mod'（主持人）、'other'（媒體提問人）、'skip'（只用在標記）或候選人 id（c1、c2…） */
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
