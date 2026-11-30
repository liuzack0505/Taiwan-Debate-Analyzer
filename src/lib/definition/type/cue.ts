// 伺服器和網頁共用的資料形狀（和 data/<uuid>/ 裡存的檔案一致）：逐字稿的一段（cue）和說話者辨識的一段。

/** 逐字稿的一段（秒）。trimmed / trimReason 是略過標記 */
export interface Cue {
  start: number;
  end: number;
  text: string;
  trimmed?: boolean;
  trimReason?: string;
}

/** 說話者辨識的一段（雲端轉錄）：時間是影片裡的秒數；voice 是這段音訊裡的說話者編號，只在同一個 piece（音訊段）裡有意義，每一段重新編號 */
export interface VoiceSegment {
  piece: number;
  voice: number;
  start: number;
  end: number;
  text: string;
}
