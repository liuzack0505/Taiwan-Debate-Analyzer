export interface Cue {
  start: number;
  end: number;
  text: string;
  trimmed?: boolean;
  trimReason?: string;
}

/** voice 只在同一個 piece（音訊段）裡有意義，每一段重新編號 */
export interface VoiceSegment {
  piece: number;
  voice: number;
  start: number;
  end: number;
  text: string;
}
