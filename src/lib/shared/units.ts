// 切分單位：一輪發言（同一位講者連續、有文字、沒略過的 cue）和每一輪切好的單位。純函式，網頁和伺服器共用。
// 一輪用「講者、第一個 cue、最後一個 cue」認；講者改了之後，對不上目前輪次的舊單位就不用
import { buildSentences, MIN_UNIT_CHARS, unitStarts } from './segment.ts';
import type { Cue, Sentence, SpeakerId } from './types.ts';

const SKIP_SPEAKERS = new Set(['trimmed']); // 略過的內容不分析，也不切

/** 一輪發言：同一位講者連續、有文字的 cue（編號是整份逐字稿的編號） */
export interface SplitTurn {
  speaker: SpeakerId;
  cues: number[];
  /** 第 3 版切出來的句子開頭（退回用） */
  sentenceStarts: number[];
}

export function splitTurns(cues: Cue[], who: SpeakerId[], minChars?: number): SplitTurn[] {
  const sentenceStarts = new Set(unitStarts(buildSentences(cues, who, { version: 3, minChars })));
  const out: SplitTurn[] = [];
  for (let i = 0; i < cues.length; i++) {
    if (!cues[i].text.trim()) continue;
    const last = out.at(-1);
    if (last && last.speaker === who[i] && last.cues.at(-1) === prevNonEmpty(cues, i)) last.cues.push(i);
    else out.push({ speaker: who[i], cues: [i], sentenceStarts: [] });
  }
  for (const t of out) t.sentenceStarts = t.cues.filter((i, k) => k === 0 || sentenceStarts.has(i));
  return out.filter((t) => !SKIP_SPEAKERS.has(t.speaker));
}
function prevNonEmpty(cues: Cue[], i: number): number {
  for (let k = i - 1; k >= 0; k--) if (cues[k].text.trim()) return k;
  return -1;
}

/** 一輪發言切好的單位：starts 是每個單位開頭的 cue 編號；fallback 表示用了「一句一個單位」 */
export interface UnitTurn {
  speaker: SpeakerId;
  from: number;
  to: number;
  starts: number[];
  fallback: boolean;
}
/** 切分單位這一步的結果（units.json） */
export interface UnitsFile {
  model: string | null;
  turns: UnitTurn[];
  /** 切的時候用的「短句併入鄰句的字數」：之後重建這一筆的單位都用這個值（沒有就是預設 10） */
  minUnitChars?: number;
  /** 切分單位的語言模型請求花費合計（美元；只切改到的輪次時加上留下的） */
  modelCost?: number;
}

export const turnKey = (t: { speaker: SpeakerId; cues?: number[]; from?: number; to?: number }) => (t.cues ? `${t.speaker}:${t.cues[0]}:${t.cues.at(-1)}` : `${t.speaker}:${t.from}:${t.to}`);

/** 每一輪對上的單位（沒有就是 undefined） */
export function unitsOf(file: UnitsFile | null | undefined, turns: SplitTurn[]): (UnitTurn | undefined)[] {
  const byKey = new Map((file?.turns ?? []).map((u) => [turnKey(u), u]));
  return turns.map((t) => byKey.get(turnKey(t)));
}

/** 這一筆現在的單位用的「短句併入鄰句的字數」：已經切好的單位用切的時候存的值（單位才一致），還沒切就用現在的設定 */
export function unitsMinChars(file: UnitsFile | null | undefined, setting: number): number {
  return file?.turns?.length ? (file.minUnitChars ?? MIN_UNIT_CHARS) : setting;
}

/** 這一筆現在的單位：切分單位這一步、分析開始時和網頁都從這裡讀，數量和分組才一樣 */
export interface UnitPlan {
  minChars: number;
  /** 目前講者分段下要切的輪次 */
  turns: SplitTurn[];
  /** 每一輪對上的單位（沒有就是 undefined） */
  have: (UnitTurn | undefined)[];
  /** 每一輪都有單位時，整份的分組（每個單位開頭的 cue）；有一輪沒有就是 null */
  groups: number[] | null;
  /** 有輪次，而且每一輪都有單位 */
  complete: boolean;
  /** 第 4 版的單位：還沒切的輪次先用句子。complete 時就是分析會分類的單位 */
  units: Sentence[];
  /** 送去切的輪次（超過一個 cue 的） */
  asked: number;
  /** 其中切不成功、改成一句一個單位的輪次 */
  fallback: number;
}

/** sc：略過的 cue 已經標成 'trimmed' 的講者（speakerCues）；file：units.json；setting：設定頁現在的字數 */
export function unitPlan(sc: { cues: Cue[]; who: SpeakerId[] }, file: UnitsFile | null | undefined, setting: number): UnitPlan {
  const minChars = unitsMinChars(file, setting);
  const turns = splitTurns(sc.cues, sc.who, minChars);
  const have = unitsOf(file, turns);
  const complete = turns.length > 0 && have.every(Boolean);
  const groups = complete ? have.flatMap((u) => u!.starts) : null;
  const units = turns.length ? buildSentences(sc.cues, sc.who, { version: 4, groups: turns.flatMap((t, k) => have[k]?.starts ?? t.sentenceStarts), minChars }) : [];
  const multi = (k: number) => turns[k].cues.length > 1;
  return {
    minChars,
    turns,
    have,
    groups,
    complete,
    units,
    asked: turns.filter((_, k) => multi(k)).length,
    fallback: have.filter((u, k) => multi(k) && u?.fallback).length,
  };
}
