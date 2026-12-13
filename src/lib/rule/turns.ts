import { buildSentences, unitStarts } from './segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { SpeakerId } from '#lib/definition/type/speaker.ts';

export interface Turn {
  speaker: SpeakerId;
  from: number;
  to: number;
  trimmed: boolean;
}

export function turns(cues: Cue[], speakers: SpeakerId[], trimmed: boolean[] = []): Turn[] {
  const out: Turn[] = [];
  for (let i = 0; i < cues.length; i++) {
    const last = out[out.length - 1];
    const tr = Boolean(trimmed[i]);
    if (last && last.speaker === speakers[i] && last.trimmed === tr) last.to = i;
    else out.push({ speaker: speakers[i], from: i, to: i, trimmed: tr });
  }
  return out;
}

export function sectionTurns(cues: Cue[], speakers: SpeakerId[], trimmed: boolean[]): Turn[] {
  return turns(cues, speakers, trimmed).filter(
    (t) => !t.trimmed && cues.slice(t.from, t.to + 1).some((c) => c.text.trim()),
  );
}

export interface SplitTurn {
  speaker: SpeakerId;
  cues: number[];
  sentenceStarts: number[];
}

/** who：略過的 cue 已經標成 'trimmed' 的講者（saved-run.ts 的 speakerCues） */
export function splitTurns(cues: Cue[], who: SpeakerId[], minChars?: number): SplitTurn[] {
  const sentenceStarts = new Set(unitStarts(buildSentences(cues, who, { version: 3, minChars })));
  const out: SplitTurn[] = [];
  let prev = -1;
  for (let i = 0; i < cues.length; i++) {
    if (!cues[i].text.trim()) continue;
    const last = out.at(-1);
    if (last && last.speaker === who[i] && last.cues.at(-1) === prev) last.cues.push(i);
    else out.push({ speaker: who[i], cues: [i], sentenceStarts: [] });
    prev = i;
  }
  for (const t of out) t.sentenceStarts = t.cues.filter((i, k) => k === 0 || sentenceStarts.has(i));
  return out.filter((t) => t.speaker !== 'trimmed');
}

type UnitLike = { id: string; speaker: SpeakerId };

/** 略過的單位結束一輪、自己不算 */
export function exchangeTurns<U extends UnitLike>(units: readonly U[]): { speaker: SpeakerId; units: U[] }[] {
  const out: { speaker: SpeakerId; units: U[] }[] = [];
  let open: { speaker: SpeakerId; units: U[] } | null = null;
  for (const u of units) {
    if (u.speaker === 'trimmed') {
      open = null;
      continue;
    }
    if (!open || open.speaker !== u.speaker) out.push((open = { speaker: u.speaker, units: [] }));
    open.units.push(u);
  }
  return out;
}

/** 略過的單位先拿掉，不打斷一輪 */
export function speakingOrder(units: Iterable<UnitLike>): { turnOf: Map<string, number>; speakers: SpeakerId[] } {
  const turnOf = new Map<string, number>();
  const speakers: SpeakerId[] = [];
  for (const u of units) {
    if (u.speaker === 'trimmed') continue;
    if (speakers.at(-1) !== u.speaker) speakers.push(u.speaker);
    turnOf.set(u.id, speakers.length - 1);
  }
  return { turnOf, speakers };
}
