import type { SectionKind } from '#lib/rule/exchanges.ts';
import { MOD, OTHER } from '#lib/rule/segment.ts';
import type { Cue, VoiceSegment } from '#lib/definition/type/cue.ts';
import type { Mark, SpeakerId } from '#lib/definition/type/speaker.ts';

/** 太短的段（例如「嗯，」）不算換人 */
export const FILLER_SECONDS = 1;
export const FILLER_CHARS = 3;
export const isFiller = (v: Pick<VoiceSegment, 'start' | 'end' | 'text'>) =>
  v.end - v.start < FILLER_SECONDS || v.text.replace(/[^\p{L}\p{N}]/gu, '').length < FILLER_CHARS;

export interface VoiceTurn {
  piece: number;
  voice: number;
  start: number;
  end: number;
  text: string;
}

// 說話者編號只在同一段音訊（piece）裡有意義：每一段音訊的開頭一定是新的說話段
export function voiceTurns(voices: VoiceSegment[] | null | undefined): VoiceTurn[] {
  const kept = (voices ?? []).filter((v) => !isFiller(v)).sort((a, b) => a.piece - b.piece || a.start - b.start);
  const out: VoiceTurn[] = [];
  for (const v of kept) {
    const last = out.at(-1);
    if (last && last.piece === v.piece && last.voice === v.voice) {
      last.end = Math.max(last.end, v.end);
      last.text += v.text;
    } else out.push({ piece: v.piece, voice: v.voice, start: v.start, end: v.end, text: v.text });
  }
  return out;
}

export interface TurnName {
  speaker: SpeakerId | null;
  kind: SectionKind | null;
}

export function marksFromTurns({
  turns,
  names,
  cues,
}: {
  turns: VoiceTurn[];
  names: TurnName[];
  cues: Pick<Cue, 'start'>[];
}): { marks: Mark[]; kinds: Map<number, SectionKind> } {
  const marks: Mark[] = [];
  const kinds = new Map<number, SectionKind>();
  if (!turns.length || !cues.length) return { marks, kinds };
  let prev: SpeakerId | '' = MOD;
  let lastCue = -1;
  turns.forEach((t, k) => {
    const { speaker, kind } = names[k] ?? { speaker: null, kind: null };
    if (k === 0 && speaker === MOD) {
      // 一開始所有句子都是主持人：不用換人點，只記種類
      if (kind) kinds.set(0, kind);
      lastCue = 0;
      return;
    }
    const cue = nearestCue(cues, t.start);
    if (speaker !== null && speaker === prev) return;
    if (cue <= lastCue) return; // 太近（落在同一個 cue 或更前面）：前一個換人點算數
    marks.push(speaker ? { cue, speaker, suggested: true } : { cue, speaker: OTHER, suggested: true, unknown: true });
    if (kind) kinds.set(cue, kind);
    prev = speaker ?? '';
    lastCue = cue;
  });
  return { marks, kinds };
}

function nearestCue(cues: Pick<Cue, 'start'>[], t: number): number {
  let best = 0;
  for (let i = 1; i < cues.length; i++) if (Math.abs(cues[i].start - t) < Math.abs(cues[best].start - t)) best = i;
  return best;
}
