// 說話者辨識（雲端轉錄的 voices）→ 換人點。純函式，不呼叫任何模型。
// 說話者編號只在同一段音訊（piece）裡有意義：每一段裡換了編號、還有每一段的開頭，都是一個「說話段」（voice turn）。
// 每個說話段是誰、是哪一種段落，由講者模型決定（turn-names.ts）；這裡把名字換成換人點：和前一段同一位講者就併在一起。
import type { SectionKind } from '#lib/rule/exchanges.ts';
import { MOD, OTHER } from '#lib/rule/segment.ts';
import type { Cue, VoiceSegment } from '#lib/definition/type/cue.ts';
import type { Mark, SpeakerId } from '#lib/definition/type/speaker.ts';

/** 太短的段（例如「嗯，」）不算換人 */
export const FILLER_SECONDS = 1;
export const FILLER_CHARS = 3;
export const isFiller = (v: Pick<VoiceSegment, 'start' | 'end' | 'text'>) =>
  v.end - v.start < FILLER_SECONDS || v.text.replace(/[^\p{L}\p{N}]/gu, '').length < FILLER_CHARS;

/** 一個說話段：同一段音訊裡、同一個說話者編號連續說的話 */
export interface VoiceTurn {
  piece: number;
  voice: number;
  start: number;
  end: number;
  text: string;
}

// 去掉太短的段，同一段音訊裡相鄰、同一個編號的段併成一個說話段；每一段音訊的開頭一定是新的說話段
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

/** 講者模型給每個說話段的答案：講者（null 是不知道）和段落種類（null 是沒給） */
export interface TurnName {
  speaker: SpeakerId | null;
  kind: SectionKind | null;
}

// 有名字的說話段 → 建議的換人點和每一輪開頭的段落種類。
// 換人點放在開始時間最接近的 cue；和前一個說話段同一位講者就不換（併成一輪）；不知道是誰的標成 unknown（講者先記成「其他」）。
// 一開始所有句子都是主持人，所以第一個說話段是主持人時不用換人點。kinds：每一輪開頭的 cue → 那一輪第一個說話段的種類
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
      // 一開始就是主持人：不用換人點，只記種類
      if (kind) kinds.set(0, kind);
      lastCue = 0;
      return;
    }
    const cue = nearestCue(cues, t.start);
    if (speaker !== null && speaker === prev) return; // 同一位講者：併進前一輪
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
