// 輪次（turn）：一位講者連著說的一段。哪裡要用輪次都從這裡拿，規則才不會各寫一份（CONTEXT.md 的 Turn）。純函式，網頁和伺服器共用。
//
// 在 cue 上：
// - turns：講者輪次。連續同一位講者、「略過」狀態也一樣的 cue（空的 cue 也算在內）。逐字稿、時間軸、發言順序的提醒用它。
// - sectionTurns：段落的輪次。講者輪次裡沒略過、有文字的；段落（Section）的種類就記在這些輪次上，網頁的段落清單和伺服器補種類都用它。
// - splitTurns：切分單位的輪次。連續同一位講者、有文字的 cue（中間空的 cue 不打斷），略過的不算；一輪用「講者、第一個、最後一個 cue」認。
// 在單位上：
// - exchangeTurns：找交鋒的輪次。連續同一位講者的單位；略過的單位結束一輪、自己不算。伺服器一輪送一次請求，「第 N 輪」就是它的編號。
// - speakingOrder：誰接著誰說。先拿掉略過的單位再分輪，所以「甲、略過、甲」是同一輪。判斷「直接回應」和圖上疊方塊用它。
import { buildSentences, unitStarts } from './segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { SpeakerId } from '#lib/definition/type/speaker.ts';

export interface Turn {
  speaker: SpeakerId;
  from: number;
  to: number;
  trimmed: boolean;
}

/** 講者輪次。trimmed：每個 cue 是否被略過（可省略） */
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

/** 段落的輪次：沒略過、有文字的講者輪次 */
export function sectionTurns(cues: Cue[], speakers: SpeakerId[], trimmed: boolean[]): Turn[] {
  return turns(cues, speakers, trimmed).filter(
    (t) => !t.trimmed && cues.slice(t.from, t.to + 1).some((c) => c.text.trim()),
  );
}

/** 切分單位的一輪：同一位講者連續、有文字的 cue（編號是整份逐字稿的編號） */
export interface SplitTurn {
  speaker: SpeakerId;
  cues: number[];
  /** 第 3 版切出來的句子開頭（退回用） */
  sentenceStarts: number[];
}

/** who：略過的 cue 已經標成 'trimmed' 的講者（saved-run.ts 的 speakerCues） */
export function splitTurns(cues: Cue[], who: SpeakerId[], minChars?: number): SplitTurn[] {
  const sentenceStarts = new Set(unitStarts(buildSentences(cues, who, { version: 3, minChars })));
  const out: SplitTurn[] = [];
  let prev = -1; // 上一個有文字的 cue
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

/** 找交鋒的輪次：略過的單位結束一輪、自己不算 */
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

/** 誰接著誰說：turnOf 是每個單位在第幾輪，speakers 是每一輪的講者。略過的單位先拿掉，不打斷一輪 */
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
