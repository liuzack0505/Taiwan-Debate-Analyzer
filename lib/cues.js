// 字元串 → 字幕（cue）：在每個標點後面切，cue 的文字保留它結尾的標點，時間取自它自己的字。
// 簡體 → 繁體的轉換在切好 cue 之後做（一個 cue 一個 cue 轉），這樣就算詞組轉換改變了字數，時間也還在對的 cue 上。
import { Converter } from 'opencc-js/cn2t';

// 台灣標準寫法（opencc 的 tw：只換字，不換詞組）：「台積電」會寫成「臺積電」，和人工逐字稿一樣（它寫「臺」179 次、「台」0 次）
const toTw = Converter({ from: 'cn', to: 'tw' });
export const toTraditional = (text) => toTw(String(text));

// chars: [{ ch, start, end, mark }]（mark 是這個字後面的標點，可能是空字串）
// breaks：Set，裡面的字元索引後面一定要結束 cue（每一段辨識的結尾；不補標點，句子還是會接著下一個 cue 繼續）
// convert：每個 cue 的文字轉換函式（預設不轉）。回傳 [{ start, end, text }]，依時間排序，後一個 cue 開始前前一個一定結束
export function cuesFromChars(chars, { breaks = new Set(), convert = (t) => t } = {}) {
  const cues = [];
  let text = '';
  let start = null;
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
  for (let i = 0; i < cues.length - 1; i++) cues[i].end = Math.max(cues[i].start, Math.min(cues[i].end, cues[i + 1].start));
  return cues;
}
