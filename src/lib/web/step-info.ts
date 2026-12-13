import { classifyEstimate, exchangeEstimate, formatEstimate, summaryEstimate, turnModelEstimate } from './estimates.ts';
import { capInputs, policyInputs } from '#lib/rule/policy.ts';
import { exchangeTurns } from '#lib/rule/turns.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';
import type { Who } from './util.ts';

export type SplitState = { state: 'idle' | 'running' | 'ok' | 'error'; error: string };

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

export function exchangeEstimateText(sents: readonly Sentence[], model: string | null | undefined): string {
  if (!model) return '';
  const turns = exchangeTurns(sents); // 伺服器一輪送一次請求：和它一樣分輪（略過的單位結束一輪）
  const chars = turns.reduce((n, t) => n + t.units.reduce((m, s) => m + s.text.length, 0), 0);
  return formatEstimate(exchangeEstimate(chars, turns.length, model));
}

/** 這筆分析的逐句分類會用什麼：Jev、模擬的，或沒有金鑰所以不能做 */
export type Classifier = 'jev' | 'mock' | 'none';
export const classifierOf = (
  config: { mode?: string; jevKey?: boolean } | null | undefined,
  sample: boolean,
): Classifier => (config?.mode === 'mock' ? 'mock' : config?.jevKey !== false ? 'jev' : sample ? 'mock' : 'none');

export function analyzeInfo(p: {
  split: SplitState['state'];
  sents: readonly Sentence[];
  candIds: ReadonlySet<string>;
  contextBefore: number;
  exchangeModel: string | null | undefined;
  who: (id: string) => Who;
  classifier?: Classifier;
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
  const classify =
    p.classifier === 'mock'
      ? '的分類是模擬的（沒有用 Jev），不花費用。'
      : p.classifier === 'none'
        ? ''
        : formatEstimate(classifyEstimate(chars, items.length));
  const estimate = classify + (classify && est ? `找交鋒${est}` : '');
  return { text: counts + estimate, counts, estimate, items: items.length };
}

export function redoExchangesInfo(sentences: readonly Sentence[], model: string | null | undefined): string {
  if (!sentences.length) return '';
  const est = exchangeEstimateText(sentences, model);
  return est ? `只重做交鋒分析${est}` : '';
}

export function speakersInfo(p: {
  cues: readonly Cue[];
  marks: number;
  turns: number;
  model: string | null | undefined;
}): string {
  const chars = p.cues.reduce((n, c) => n + c.text.length, 0);
  return `${p.marks} 個換人點、${p.turns} 輪發言。重新建議${formatEstimate(turnModelEstimate(chars, p.model))}`;
}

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
