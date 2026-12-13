import { mockMode } from '../model-call.ts';
import '../env.ts';
import { settingNum, settingText } from '../settings.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Label } from '#lib/definition/type/unit.ts';
import { mockClassify } from './mock.ts';
import { pool } from '../pool.ts';
import { buildClassifyQuestions, type Question } from './questions.ts';

const ENDPOINT = process.env.JEV_ENDPOINT || 'https://api.typesafe.ai/v1/systemone';
export interface JevOpts {
  signal?: AbortSignal;
  model?: string;
  concurrency?: number;
  mock?: boolean;
}
export const jevModel = (): string => settingText('JEV_MODEL');
const opts = (o: JevOpts) => ({
  signal: o.signal,
  model: o.model ?? jevModel(),
  concurrency: o.concurrency ?? settingNum('JEV_CONCURRENCY'),
});

// DEBATE_TEST_MOCK_CLASSIFY=1 只給測試用：分類用模擬的，其他步驟照樣問假的模型
export function isMock(): boolean {
  return mockMode() || process.env.DEBATE_TEST_MOCK_CLASSIFY === '1';
}
// 範例資料沒有 Jev 金鑰也能試：分類用模擬的
export const mockLabels = (sample: boolean): boolean => isMock() || (sample && !process.env.TYPESAFE_API_KEY);
export const canClassify = (sample: boolean): boolean => mockLabels(sample) || !!process.env.TYPESAFE_API_KEY;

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

export async function callJev(
  state: Record<string, unknown>,
  questions: Record<string, Question>,
  model: string = jevModel(),
): Promise<JevResponse> {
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

const pick = (a: JevAnswer | undefined) => ({ value: a?.choice ?? null, confidence: a?.confidence ?? 0 });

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

export async function classify(
  items: ClassifyItem[],
  candidates: Candidate[],
  o: JevOpts = {},
): Promise<ClassifyResult> {
  const { signal, model: jm, concurrency } = opts(o);
  if (o.mock || isMock())
    return { mode: 'mock', model: 'mock', results: items.map((it) => mockClassify(it, candidates)) };

  let usage = 0;
  let model = jm;
  const results = await pool(items, { concurrency, signal }, async (it): Promise<Label> => {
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
    };
  });
  return { mode: 'jev', model, inputTokens: usage, results };
}
