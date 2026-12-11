// 2026 台北市長辯論（ETtoday 文字紀錄）的測試資料：整場辯論（開場、申論、交叉詰問、媒體提問、結論，包括主持人）。
// handSplit 存的是人工切的單位在一輪文字裡的開頭位置；handUnits 把它切回文字
import { readFileSync } from 'node:fs';

export interface DebateTurn {
  row: number;
  label: string;
  speaker: string;
  /** 提問、回答、追問、再答、申論、結論、問候；主持人是「主持」 */
  act: string;
  /** 文字紀錄的段落：開場、申論和結論都算 statement */
  section: 'statement' | 'cross' | 'question';
  text: string;
  expectedParentRow: number | null;
}
export interface DebateFixture {
  turns: DebateTurn[];
  handSplit: Record<string, number[]>;
  /** Claude 對全部發言切的單位（格式同 handSplit） */
  claudeSplit: Record<string, number[]>;
}

export const debate = JSON.parse(
  readFileSync(new URL('../fixtures/taipei-debate-2026.json', import.meta.url), 'utf8'),
) as DebateFixture;

export const turnText = (row: number | string) => debate.turns.find((t) => String(t.row) === String(row))!.text;

const cut = (text: string, at: number[]) => at.map((s, k) => text.slice(s, at[k + 1] ?? text.length));

/** 人工切好的單位（文字） */
export const handUnits = (row: number | string): string[] => cut(turnText(row), debate.handSplit[String(row)]);

/** Claude 切好的單位（文字）；每一輪發言都有 */
export const claudeUnits = (row: number | string): string[] => cut(turnText(row), debate.claudeSplit[String(row)]);

/** 同一場辯論 TVBS 直播的說話者辨識結果（沒有音訊）：每一段的音訊段、說話者、時間、繁體文字；turns 是 ETtoday 每一輪開頭在影片裡的秒數 */
export interface VoiceFixture {
  pieces: { start: number; end: number }[];
  voices: import('#lib/definition/type/cue.ts').VoiceSegment[];
  turns: { row: number; speaker: string; start: number | null }[];
}
export const tvbs = JSON.parse(
  readFileSync(new URL('../fixtures/tvbs-voices-2026.json', import.meta.url), 'utf8'),
) as VoiceFixture;
