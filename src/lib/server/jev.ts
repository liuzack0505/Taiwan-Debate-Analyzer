import './env.ts';
import { settingNum, settingText } from './settings.ts';
import type { Candidate, Label } from '../shared/types.ts';
import { mockAnswer, mockClassify, mockFollowUp, mockLink, mockReply, type AnswerItem, type AnswerResult, type DefenseItem, type FollowUpItem, type FollowUpResult, type LinkResult, type ReplyItem, type ReplyResult } from './mock.ts';
import { buildAnswerQuestions, buildClassifyQuestions, buildFollowUpQuestion, buildLinkQuestion, buildReplyQuestion, LINK_MIN_CONFIDENCE, TURN_CHARS, type Question } from './questions.ts';

const ENDPOINT = process.env.JEV_ENDPOINT || 'https://api.typesafe.ai/v1/systemone';
/** 一次分析用的 Jev 設定：分析開始時讀一次（設定頁存的值），一直用到這次分析做完 */
export interface JevOpts {
  signal?: AbortSignal;
  model?: string;
  concurrency?: number;
}
export const jevModel = (): string => settingText('JEV_MODEL');
const opts = (o: JevOpts) => ({ signal: o.signal, model: o.model ?? jevModel(), concurrency: o.concurrency ?? settingNum('JEV_CONCURRENCY') });

export function isMock(): boolean {
  return process.env.MOCK === '1' || !process.env.TYPESAFE_API_KEY;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface JevAnswer {
  choice?: string;
  confidence?: number;
  probabilities?: Record<string, number>;
  noul?: number;
}
interface JevResponse {
  model?: string;
  answers: Record<string, JevAnswer | undefined>;
  usage?: { input_tokens?: number };
}

export async function callJev(state: Record<string, unknown>, questions: Record<string, Question>, model: string = jevModel()): Promise<JevResponse> {
  const body = JSON.stringify({ model, state, questions });
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.TYPESAFE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body,
    });
    if (res.ok) return res.json();
    if (res.status === 429 || res.status === 529) {
      await sleep(500 * 2 ** attempt + Math.random() * 300);
      continue;
    }
    const detail = await res.text().catch(() => '');
    const err = Object.assign(new Error(`Jev 回傳 ${res.status}：${detail.slice(0, 300)}`), { status: res.status });
    throw err;
  }
  throw new Error('Jev 持續回報流量過高（429/529），請稍後再試，或在設定頁調低「同時送出的分類請求」');
}

// signal 被中止後不再開始新的項目；已經做完的留在結果裡，沒做的位置是空的（undefined）
export async function mapPool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>, signal?: AbortSignal): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length && !signal?.aborted) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const pick = (a: JevAnswer | undefined) => ({ value: a?.choice ?? null, confidence: a?.confidence ?? 0 });

// items: [{ id, speakerId, text, context: ["1號 林志明：……"] }]
// candidates: [{ id, label }]
export interface ClassifyItem {
  id: string;
  speakerId: string;
  text: string;
  context: string[];
  contextAfter?: string[];
}
export interface ClassifyResult {
  mode: 'mock' | 'jev';
  model: string;
  inputTokens?: number;
  results: (Label | undefined)[];
}

export async function classify(items: ClassifyItem[], candidates: Candidate[], o: JevOpts = {}): Promise<ClassifyResult> {
  const { signal, model: jm, concurrency } = opts(o);
  if (isMock()) return { mode: 'mock', model: 'mock', results: items.map((it) => mockClassify(it, candidates)) };

  let usage = 0;
  let model = jm;
  const results = await mapPool(items, concurrency, async (it): Promise<Label> => {
    const speaker = candidates.find((c) => c.id === it.speakerId);
    const state = {
      candidates: candidates.map((c) => c.label),
      speaker: speaker?.label ?? it.speakerId,
      context_before: it.context,
      sentence: it.text,
      context_after: it.contextAfter ?? [],
    };
    const res = await callJev(state, buildClassifyQuestions(it.speakerId, candidates), jm);
    const a = res.answers;
    usage += res.usage?.input_tokens ?? 0;
    model = res.model ?? model;
    const fn = pick(a.function);
    return {
      id: it.id,
      function: fn.value as string,
      functionConfidence: fn.confidence,
      functionProbs: a.function?.probabilities ?? {},
      topic: pick(a.topic).value as string,
      topicConfidence: pick(a.topic).confidence,
      target: pick(a.target).value as string,
      targetConfidence: pick(a.target).confidence,
      defenseType: pick(a.defense_type).value as string,
      defenseConfidence: pick(a.defense_type).confidence,
      ...(a.speech_act ? { speechAct: pick(a.speech_act).value as string, speechActConfidence: pick(a.speech_act).confidence } : {}),
    };
  }, signal);
  return { mode: 'jev', model, inputTokens: usage, results };
}

// defenses: [{ id, speakerId, text, options: [{ id, speakerLabel, text }] }]
export interface LinkResponse {
  mode: 'mock' | 'jev';
  model: string;
  inputTokens?: number;
  results: (LinkResult | undefined)[];
}

export async function link(defenses: DefenseItem[], candidates: Candidate[], o: JevOpts = {}): Promise<LinkResponse> {
  const { signal, model: jm, concurrency } = opts(o);
  if (isMock()) return { mode: 'mock', model: 'mock', results: defenses.map((d) => mockLink(d)) };

  let usage = 0;
  const results = await mapPool(defenses, concurrency, async (d): Promise<LinkResult> => {
    if (!d.options.length) return { id: d.id, attackId: null, confidence: 0 };
    const speaker = candidates.find((c) => c.id === d.speakerId);
    const res = await callJev(
      { speaker: speaker?.label ?? d.speakerId, sentence: d.text },
      buildLinkQuestion(d.options),
      jm
    );
    usage += res.usage?.input_tokens ?? 0;
    const ans = res.answers.responds_to;
    const idx = ans?.choice?.startsWith('a') ? Number(ans.choice.slice(1)) : -1;
    const ok = idx >= 0 && (ans?.confidence ?? 0) >= LINK_MIN_CONFIDENCE;
    return { id: d.id, attackId: ok ? d.options[idx].id : null, confidence: ans?.confidence ?? 0 };
  }, signal);
  return { mode: 'jev', model: jm, inputTokens: usage, results };
}

// ---- 提問與交叉詰問（第 4 版） ----

/** 太長的發言只留頭和尾（中間用「……」接起來），讓回答的判斷看得到開場和結論 */
export function cutText(text: string, max = TURN_CHARS): string {
  if (text.length <= max) return text;
  const half = Math.floor((max - 1) / 2);
  return `${text.slice(0, half)}……${text.slice(text.length - half)}`;
}

export interface Batch<R> {
  mode: 'mock' | 'jev';
  inputTokens?: number;
  results: (R | undefined)[];
}
const labelOf = (candidates: Candidate[], id: string) => (candidates.find((c) => c.id === id) as { label?: string } | undefined)?.label ?? id;

// 第三階段：每個候選人的單位在回應哪一個先前別人的單位；信心太低算沒有
export async function replyParents(items: ReplyItem[], candidates: Candidate[], o: JevOpts = {}): Promise<Batch<ReplyResult>> {
  const { signal, model: jm, concurrency } = opts(o);
  if (isMock()) return { mode: 'mock', results: items.map(mockReply) };
  let usage = 0;
  const results = await mapPool(items, concurrency, async (it): Promise<ReplyResult> => {
    if (!it.options.length) return { id: it.id, parentId: null, confidence: 0 };
    const res = await callJev({ speaker: labelOf(candidates, it.speakerId), sentence: it.text }, buildReplyQuestion(it.options), jm);
    usage += res.usage?.input_tokens ?? 0;
    const ans = res.answers.replies_to;
    const idx = ans?.choice?.startsWith('u') ? Number(ans.choice.slice(1)) : -1;
    const ok = idx >= 0 && idx < it.options.length && (ans?.confidence ?? 0) >= LINK_MIN_CONFIDENCE;
    return { id: it.id, parentId: ok ? it.options[idx].id : null, confidence: ans?.confidence ?? 0 };
  }, signal);
  return { mode: 'jev', inputTokens: usage, results };
}

// 第四階段：一個問題，某位候選人有沒有回答（回答、隱含回答、沒有回答）；沒有回答時是哪一種不回答
export async function judgeAnswers(items: AnswerItem[], candidates: Candidate[], o: JevOpts = {}): Promise<Batch<AnswerResult>> {
  const { signal, model: jm, concurrency } = opts(o);
  if (isMock()) return { mode: 'mock', results: items.map(mockAnswer) };
  let usage = 0;
  const results = await mapPool(items, concurrency, async (it): Promise<AnswerResult> => {
    const res = await callJev({ speaker: labelOf(candidates, it.speakerId), question: cutText(it.question), reply: cutText(it.reply) }, buildAnswerQuestions(), jm);
    usage += res.usage?.input_tokens ?? 0;
    const answered = pick(res.answers.answered);
    const non = pick(res.answers.non_reply_type);
    const value = (answered.value as string) ?? 'none';
    return { key: it.key, answered: value, nonReply: value === 'none' ? ((non.value as string) ?? null) : null, confidence: answered.confidence };
  }, signal);
  return { mode: 'jev', inputTokens: usage, results };
}

// 第五階段：提問的人聽完回答之後的反應
export async function judgeFollowUps(items: FollowUpItem[], candidates: Candidate[], o: JevOpts = {}): Promise<Batch<FollowUpResult>> {
  const { signal, model: jm, concurrency } = opts(o);
  if (isMock()) return { mode: 'mock', results: items.map(mockFollowUp) };
  let usage = 0;
  const results = await mapPool(items, concurrency, async (it): Promise<FollowUpResult> => {
    const res = await callJev({ speaker: labelOf(candidates, it.speakerId), question: cutText(it.question), reply: cutText(it.reply), sentence: it.text }, buildFollowUpQuestion(), jm);
    usage += res.usage?.input_tokens ?? 0;
    const ans = pick(res.answers.follow_up);
    return { id: it.id, kind: (ans.value as string) ?? 'moves_on', confidence: ans.confidence };
  }, signal);
  return { mode: 'jev', inputTokens: usage, results };
}

