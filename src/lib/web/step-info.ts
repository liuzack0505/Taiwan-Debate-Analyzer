// 每一步卡片上的說明文字（句數、輪數、花費的粗估）：純函式，AppState 用 $derived 呼叫，給它現在的狀態
import { classifyEstimate, exchangeEstimate, formatEstimate, summaryEstimate, turnModelEstimate } from './estimates.ts';
import { capInputs, policyInputs } from '#lib/rule/policy.ts';
import { exchangeTurns } from '#lib/rule/turns.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';
import type { Who } from './util.ts';

export type SplitState = { state: 'idle' | 'running' | 'ok' | 'error'; error: string };

/** 第 2 步上面的狀態：找候選人的進度、錯誤，或找到幾位 */
export function splitStatus(p: {
  split: SplitState;
  splitText: string;
  fixed: boolean;
  warning: string | null;
  candidates: number;
}): string {
  const sp = p.split;
  if (sp.state === 'error') return sp.error;
  if (sp.state === 'running') return p.splitText;
  if (sp.state === 'ok')
    return p.fixed
      ? '範例資料自帶候選人和講者標記。'
      : p.warning || (p.candidates ? `找到 ${p.candidates} 位候選人。` : '沒有找到候選人，請自己加入。');
  return '';
}

/** 找交鋒的粗估（OpenRouter）：整場逐字稿的字數、全部說話者的輪數（rule/turns.ts 的 exchangeTurns）；沒有交鋒模型（模擬）是空的 */
export function exchangeEstimateText(sents: readonly Sentence[], model: string | null | undefined): string {
  if (!model) return '';
  const turns = exchangeTurns(sents); // 伺服器一輪送一次請求：和它一樣分輪（略過的單位結束一輪）
  const chars = turns.reduce((n, t) => n + t.units.reduce((m, s) => m + s.text.length, 0), 0);
  return formatEstimate(exchangeEstimate(chars, turns.length, model));
}

/** 第 4 步的說明：送去分類的句數、不分析的句數，加上分類和找交鋒的粗估。講者還沒切好就只說要先切 */
export function analyzeInfo(p: {
  split: SplitState['state'];
  sents: readonly Sentence[];
  candIds: ReadonlySet<string>;
  contextBefore: number;
  exchangeModel: string | null | undefined;
  who: (id: string) => Who;
}): { text: string; counts: string; estimate: string; items: number } {
  if (p.split !== 'ok') {
    const text = p.split === 'running' ? '講者切分完成後才能分析。' : '需要先成功切分講者才能分析。';
    return { text, counts: text, estimate: '', items: 0 };
  }
  const items = p.sents.filter((s) => p.candIds.has(s.speaker));
  const k = p.contextBefore;
  const ctx = (s: Sentence) =>
    p.sents.slice(Math.max(0, s.idx - k), s.idx).map((q) => `${p.who(q.speaker).label}：${q.text}`);
  const chars = items.reduce((n, s) => n + s.text.length + ctx(s).join('').length, 0);
  const skipped = p.sents.filter((s) => s.speaker === 'trimmed').length;
  const counts = `候選人發言共 ${items.length} 句，主持人等其他 ${p.sents.length - items.length - skipped} 句不分析${skipped ? `，略過的內容 ${skipped} 句也不分析` : ''}。`;
  const est = exchangeEstimateText(p.sents, p.exchangeModel);
  const estimate = formatEstimate(classifyEstimate(chars, items.length)) + (est ? `找交鋒${est}` : '');
  return { text: counts + estimate, counts, estimate, items: items.length };
}

/** 「只重做交鋒分析」的粗估（沒有分析或沒有交鋒模型就是空的） */
export function redoExchangesInfo(sentences: readonly Sentence[], model: string | null | undefined): string {
  if (!sentences.length) return '';
  const est = exchangeEstimateText(sentences, model);
  return est ? `只重做交鋒分析${est}` : '';
}

/** 第 2 步的說明：換人點和輪次，加上講者模型的粗估（送整份逐字稿的文字）。只在建議做完之後出現，所以是「重新建議」 */
export function speakersInfo(p: {
  cues: readonly Cue[];
  marks: number;
  turns: number;
  model: string | null | undefined;
}): string {
  const chars = p.cues.reduce((n, c) => n + c.text.length, 0);
  return `${p.marks} 個換人點、${p.turns} 輪發言。重新建議${formatEstimate(turnModelEstimate(chars, p.model))}`;
}

/** 第 5 步的說明：每位候選人送出去的政見句子（和伺服器一樣截掉太多的），加上粗估 */
export function summaryInfo(p: {
  sentences: Sentence[];
  labels: ReadonlyMap<string, Label>;
  overrides: ReadonlyMap<string, string>;
  candidates: Candidate[];
  model: string | null | undefined;
}): { counts: string; estimate: string } {
  const per = policyInputs({
    sentences: p.sentences,
    labels: p.labels,
    overrides: p.overrides,
    candidates: p.candidates,
  }).filter((x) => x.inputs.length);
  const sent = per.map((x) => capInputs(x.inputs).inputs);
  const n = sent.reduce((k, x) => k + x.length, 0);
  const chars = sent.reduce((k, x) => k + x.reduce((m, i) => m + i.text.length, 0), 0);
  return {
    counts: `${per.length} 位候選人共 ${n} 句政見句子。`,
    estimate: formatEstimate(summaryEstimate(chars, per.length, p.model)),
  };
}
