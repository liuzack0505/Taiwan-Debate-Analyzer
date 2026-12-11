import { buildSentences, MIN_UNIT_CHARS } from './segment.ts';
import { splitTurns, type SplitTurn } from './turns.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { SpeakerId } from '#lib/definition/type/speaker.ts';
import type { Sentence } from '#lib/definition/type/unit.ts';

export interface UnitTurn {
  speaker: SpeakerId;
  from: number;
  to: number;
  starts: number[];
  fallback: boolean;
}
export interface UnitsFile {
  model: string | null;
  turns: UnitTurn[];
  minUnitChars?: number;
  modelCost?: number;
}

export const turnKey = (t: { speaker: SpeakerId; cues?: number[]; from?: number; to?: number }) =>
  t.cues ? `${t.speaker}:${t.cues[0]}:${t.cues.at(-1)}` : `${t.speaker}:${t.from}:${t.to}`;

export function unitsOf(file: UnitsFile | null | undefined, turns: SplitTurn[]): (UnitTurn | undefined)[] {
  const byKey = new Map((file?.turns ?? []).map((u) => [turnKey(u), u]));
  return turns.map((t) => byKey.get(turnKey(t)));
}

/** 已經切好的單位用切的時候存的值（單位才一致），還沒切就用現在的設定 */
export function unitsMinChars(file: UnitsFile | null | undefined, setting: number): number {
  return file?.turns?.length ? (file.minUnitChars ?? MIN_UNIT_CHARS) : setting;
}

export interface UnitPlan {
  minChars: number;
  turns: SplitTurn[];
  have: (UnitTurn | undefined)[];
  groups: number[] | null;
  complete: boolean;
  units: Sentence[];
  asked: number;
  fallback: number;
}

/** sc：略過的 cue 已經標成 'trimmed' 的講者（speakerCues） */
export function unitPlan(
  sc: { cues: Cue[]; who: SpeakerId[] },
  file: UnitsFile | null | undefined,
  setting: number,
): UnitPlan {
  const minChars = unitsMinChars(file, setting);
  const turns = splitTurns(sc.cues, sc.who, minChars);
  const have = unitsOf(file, turns);
  const complete = turns.length > 0 && have.every(Boolean);
  const groups = complete ? have.flatMap((u) => u!.starts) : null;
  const units = turns.length
    ? buildSentences(sc.cues, sc.who, {
        version: 4,
        groups: turns.flatMap((t, k) => have[k]?.starts ?? t.sentenceStarts),
        minChars,
      })
    : [];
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
