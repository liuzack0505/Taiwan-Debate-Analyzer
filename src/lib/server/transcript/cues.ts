// 簡體 → 繁體的轉換在切好 cue 之後做（一個 cue 一個 cue 轉），這樣就算詞組轉換改變了字數，時間也還在對的 cue 上。
import { Converter } from 'opencc-js/cn2t';
import type { Cue } from '#lib/definition/type/cue.ts';

// 台灣標準寫法（opencc 的 tw：只換字，不換詞組）：「台積電」會寫成「臺積電」，和人工逐字稿一樣（它寫「臺」179 次、「台」0 次）
const toTw = Converter({ from: 'cn', to: 'tw' });
export const toTraditional = (text: unknown): string => toTw(String(text));

export interface AsrChar {
  ch: string;
  start: number;
  end: number;
  mark?: string;
}

export function cuesFromChars(
  chars: AsrChar[],
  {
    breaks = new Set<number>(),
    convert = (t: string) => t,
  }: { breaks?: Set<number>; convert?: (t: string) => string } = {},
): Cue[] {
  const cues: Cue[] = [];
  let text = '';
  let start: number | null = null;
  let end = 0;
  const flush = () => {
    if (start !== null && text) cues.push({ start, end, text: convert(text) });
    text = '';
    start = null;
  };
  chars.forEach((c, i) => {
    if (start === null) start = c.start;
    text += c.ch + (c.mark || '');
    end = c.end;
    if (c.mark || breaks.has(i)) flush();
  });
  flush();
  for (let i = 0; i < cues.length - 1; i++)
    cues[i].end = Math.max(cues[i].start, Math.min(cues[i].end, cues[i + 1].start));
  return cues;
}
