// 複查低信心（分析的第二到第六階段之間）：Jev 信心低於門檻的答案，送給語言模型（OpenRouter，預設 Claude Haiku 5.5）
// 讀整場逐字稿後重選。問題和選項用 questions.ts 裡給 Jev 的那一份（不另寫一份），只問信心低的欄位。
// 回答要通過檢查（每個項目剛好一次、問的欄位都有答案、答案是那一題的選項）；不通過就把原因告訴模型重問一次，
// 還是不通過的欄位留著 Jev 的答案。網路、金鑰、取消直接丟出去：分析失敗，接續時只問還沒問過的。
import './env.ts';
import type { Label, RecheckField } from '../shared/types.ts';
import { mapPool } from './jev.ts';
import { buildAnswerQuestions, type Question } from './questions.ts';
import { canLink, type LinkChatFn } from './reply-links.ts';
import { chatFull, parseJsonLoose, SpeakerError, type ChatInput } from './speakers.ts';
import { DEFAULT_TEXT_MODEL, settingText } from './settings.ts';

export const DEFAULT_RECHECK_MODEL = DEFAULT_TEXT_MODEL;
/** 複查的模型（設定頁的「複查低信心」）；分析開始時讀一次 */
export const recheckModel = (): string => settingText('RECHECK_MODEL');
/** 模擬模式或沒有 OpenRouter 金鑰：不複查 */
export const canRecheck = canLink;

// 測試可以換掉真的模型呼叫
export const deps: { chatFn: LinkChatFn } = { chatFn: chatFull };
/** 不送 temperature；輸出最多 16000 token，其中推理最多 6000；要 OpenRouter 回報花費 */
export const RECHECK_REQUEST = { temperature: null, extra: { max_tokens: 16000, reasoning: { max_tokens: 6000 }, usage: { include: true } } } as const;

export const RECHECK_SYSTEM = `你要重新判斷一場臺灣選舉辯論裡，另一個分類模型（Jev）不太確定的答案。
使用者會先給整場辯論的逐字稿，每行一個單位，格式是「編號|說話者|文字」。主持人和媒體提問人的單位，說話者後面標了（提問）、（背景）或（程序）。
接著會給一批項目（JSON）。每個項目有：
- id：項目的編號。分類的項目是逐字稿裡那個單位的編號。
- where：項目在逐字稿裡的位置（有的話）。
- state：分類模型看到的欄位，文字裡用反引號指到的欄位名稱都在這裡。
- questions：要回答的題目。每題有 instructions（問題）和 criteria（選項：鍵和說明）。

請讀逐字稿裡項目前後的話，不要只看 state，對每個項目的每一題選一個選項。答案只能是那一題 criteria 的鍵，不要自己加選項。
只輸出一個 JSON 物件，不要其他文字，例如：
{"items":[{"id":"s115","answers":{"speech_act":"assertion","topic":"policy"}}]}
每個項目都要出現一次，每一題都要有答案。`;

/** 一個要複查的項目：編號、位置、分類模型看到的欄位、要問的題目 */
export interface RecheckItem {
  id: string;
  where?: string;
  state: Record<string, unknown>;
  questions: Record<string, Question>;
}
/** 通過檢查的答案：項目編號 → 題目 → 選項 */
export type RecheckAnswers = Map<string, Record<string, string>>;

export function buildRecheckMessages(transcript: string, items: RecheckItem[]): ChatInput[] {
  return [
    { role: 'system', content: RECHECK_SYSTEM },
    {
      role: 'user',
      content: [
        { type: 'text', text: `整場辯論的逐字稿：\n\n${transcript}`, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `請重新判斷這一批項目：\n${JSON.stringify(items)}` },
      ],
    },
  ];
}

// 檢查模型的回答：回傳通過檢查的欄位和所有的問題（不是選項的答案丟掉）
export function validateRecheck(raw: unknown, items: RecheckItem[]): { answers: RecheckAnswers; errors: string[] } {
  const list = (raw as { items?: unknown })?.items;
  if (!Array.isArray(list)) return { answers: new Map(), errors: ['沒有 items 陣列'] };
  const errors: string[] = [];
  const byId = new Map(items.map((it) => [it.id, it]));
  const answers: RecheckAnswers = new Map();
  const seen = new Set<string>();
  for (const x of list as { id?: string; answers?: Record<string, unknown> }[]) {
    const it = x?.id ? byId.get(x.id) : undefined;
    if (!it) {
      errors.push(`${x?.id} 不在這一批`);
      continue;
    }
    if (seen.has(it.id)) {
      errors.push(`${it.id} 出現兩次`);
      continue;
    }
    seen.add(it.id);
    const got: Record<string, string> = {};
    for (const [qid, q] of Object.entries(it.questions)) {
      const v = x.answers?.[qid];
      if (typeof v !== 'string') errors.push(`${it.id} 少了 ${qid} 的答案`);
      else if (!(v in (q.criteria ?? {}))) errors.push(`${it.id} 的 ${qid} 答案「${v}」不是選項`);
      else got[qid] = v;
    }
    if (Object.keys(got).length) answers.set(it.id, got);
  }
  for (const it of items) if (!seen.has(it.id)) errors.push(`少了 ${it.id}`);
  return { answers, errors };
}

export interface RecheckBatch {
  answers: RecheckAnswers;
  errors: string[];
  requests: number;
  /** OpenRouter 回報的花費（美元） */
  cost: number;
}

// 一批：最多兩個請求。第二個請求帶上模型的回答和問題；兩次通過檢查的欄位都留下，其他欄位沒有答案（留著 Jev 的）
export async function recheckBatch(items: RecheckItem[], transcript: string, { signal, chatFn = deps.chatFn, model = recheckModel(), retries = 1 }: { signal?: AbortSignal; chatFn?: LinkChatFn; model?: string; retries?: number } = {}): Promise<RecheckBatch> {
  const base = buildRecheckMessages(transcript, items);
  let messages = base;
  const answers: RecheckAnswers = new Map();
  let errors: string[] = ['沒有回答'];
  let cost = 0;
  let requests = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new SpeakerError('已取消');
    const { content, usage } = await chatFn(messages, { signal, model, ...RECHECK_REQUEST });
    requests++;
    cost += usage?.cost ?? 0;
    try {
      const r = validateRecheck(parseJsonLoose(content), items);
      for (const [id, got] of r.answers) answers.set(id, { ...answers.get(id), ...got });
      errors = r.errors;
    } catch (e) {
      errors = [`不是 JSON：${(e as Error).message}`];
    }
    if (!errors.length) break;
    messages = [...base, { role: 'assistant', content }, { role: 'user', content: `這個回答有問題，請修正後重新輸出完整的 JSON：\n${errors.slice(0, 40).join('\n')}` }];
  }
  return { answers, errors, requests, cost };
}

/** 全部項目分批送：第一批先單獨送（讓逐字稿進快取），其他的同時送；每批做完呼叫 onBatch。一批失敗就停掉其他批 */
export async function recheckAll(items: RecheckItem[], transcript: string, { signal, model, batch, concurrency, onBatch }: { signal: AbortSignal; model: string; batch: number; concurrency: number; onBatch: (b: RecheckBatch, done: number, total: number) => Promise<void> }): Promise<void> {
  const batches: RecheckItem[][] = [];
  for (let i = 0; i < items.length; i += batch) batches.push(items.slice(i, i + batch));
  if (!batches.length) return;
  const stop = new AbortController();
  const onAbort = () => stop.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  let failure: unknown = null;
  let done = 0;
  const one = async (b: RecheckItem[]) => {
    if (stop.signal.aborted) return;
    try {
      const r = await recheckBatch(b, transcript, { signal: stop.signal, model });
      await onBatch(r, ++done, batches.length);
    } catch (e) {
      failure ??= e;
      stop.abort();
    }
  };
  await one(batches[0]);
  if (!failure) await mapPool(batches.slice(1), concurrency, one, stop.signal);
  signal.removeEventListener('abort', onAbort);
  if (signal.aborted) throw Object.assign(new Error('已取消'), { cancelled: true });
  if (failure) throw failure;
}

// ---- 分類的五個欄位 ----

/** 欄位 → 信心欄位和 Jev 的題目編號 */
export const LABEL_FIELDS: { field: RecheckField; conf: keyof Label; qid: string }[] = [
  { field: 'function', conf: 'functionConfidence', qid: 'function' },
  { field: 'topic', conf: 'topicConfidence', qid: 'topic' },
  { field: 'target', conf: 'targetConfidence', qid: 'target' },
  { field: 'defenseType', conf: 'defenseConfidence', qid: 'defense_type' },
  { field: 'speechAct', conf: 'speechActConfidence', qid: 'speech_act' },
];

/** 一個分類裡信心低於門檻、還沒複查過的欄位 */
export function lowFields(l: Label, low: number): typeof LABEL_FIELDS {
  return LABEL_FIELDS.filter(({ field, conf }) => {
    const c = l[conf] as number | undefined;
    return c !== undefined && c < low && !(l.recheck && field in l.recheck) && l[field] !== undefined;
  });
}

/** 把複查的答案放進分類：欄位放新的答案，Jev 原本的答案記在 recheck；信心留著 Jev 的 */
export function applyLabelRecheck(l: Label, answers: Record<string, string>): Label {
  const out: Label = { ...l, recheck: { ...l.recheck } };
  for (const { field, qid } of LABEL_FIELDS) {
    const v = answers[qid];
    if (v === undefined) continue;
    out.recheck![field] = l[field] as string;
    (out as unknown as Record<string, unknown>)[field] = v;
  }
  return out;
}

/**
 * 一個回答判斷要複查的題目：「有沒有回答」信心低就兩題一起問（沒有回答的方式跟著答案變）；
 * 只有「哪一種不回答」信心低（有沒有回答是有把握的沒有回答）就只問那一題；都不低或已經問過是 null
 */
export function judgmentQuestions(j: { answered: string; confidence: number; nonReplyConfidence?: number; recheck?: unknown }, low: number): Record<string, Question> | null {
  if (j.recheck) return null;
  const all = buildAnswerQuestions();
  if (j.confidence < low) return all;
  if (j.answered === 'none' && j.nonReplyConfidence !== undefined && j.nonReplyConfidence < low) return { non_reply_type: all.non_reply_type };
  return null;
}

/** 判斷的答案：問了哪一題就換哪一題（沒問的留著）；Jev 原本的答案記在 recheck，問過了就不再問 */
export function applyJudgmentRecheck<J extends { answered: string; nonReply: string | null; recheck?: { answered: string; nonReply: string | null } }>(j: J, answers: Record<string, string>): J {
  if (answers.answered === undefined && answers.non_reply_type === undefined) return j;
  const answered = answers.answered ?? j.answered;
  const nonReply = answered === 'none' ? (answers.non_reply_type ?? (j.answered === 'none' ? j.nonReply : null)) : null;
  return { ...j, answered, nonReply, recheck: { answered: j.answered, nonReply: j.nonReply } };
}

export function applyFollowUpRecheck<F extends { kind: string; recheck?: { kind: string } }>(f: F, answers: Record<string, string>): F {
  const kind = answers.follow_up;
  return kind === undefined ? f : { ...f, kind, recheck: { kind: f.kind } };
}
