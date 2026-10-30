import './env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import type { Candidate, Label } from '../shared/types.ts';
import { mockClassify, mockLink, type DefenseItem, type LinkResult } from './mock.ts';
import { buildClassifyQuestions, buildLinkQuestion, LINK_MIN_CONFIDENCE, type Question } from './questions.ts';

const ENDPOINT = process.env.JEV_ENDPOINT || 'https://api.typesafe.ai/v1/systemone';
export const MODEL = process.env.JEV_MODEL || 'jev-1.14.0';
export const CONCURRENCY = Number(process.env.JEV_CONCURRENCY || 8);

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

export async function callJev(state: Record<string, unknown>, questions: Record<string, Question>): Promise<JevResponse> {
  const body = JSON.stringify({ model: MODEL, state, questions });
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
  throw new Error('Jev 持續回報流量過高（429/529），請稍後再試或降低 JEV_CONCURRENCY');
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

export async function classify(items: ClassifyItem[], candidates: Candidate[], { signal }: { signal?: AbortSignal } = {}): Promise<ClassifyResult> {
  if (isMock()) return { mode: 'mock', model: 'mock', results: items.map((it) => mockClassify(it, candidates)) };

  let usage = 0;
  let model = MODEL;
  const results = await mapPool(items, CONCURRENCY, async (it): Promise<Label> => {
    const speaker = candidates.find((c) => c.id === it.speakerId);
    const state = {
      candidates: candidates.map((c) => c.label),
      speaker: speaker?.label ?? it.speakerId,
      context_before: it.context,
      sentence: it.text,
      context_after: it.contextAfter ?? [],
    };
    const res = await callJev(state, buildClassifyQuestions(it.speakerId, candidates));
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
      hasEvidence: a.has_evidence?.noul ?? 0,
      isPromise: a.is_promise?.noul ?? 0,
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

export async function link(defenses: DefenseItem[], candidates: Candidate[], { signal }: { signal?: AbortSignal } = {}): Promise<LinkResponse> {
  if (isMock()) return { mode: 'mock', model: 'mock', results: defenses.map((d) => mockLink(d)) };

  let usage = 0;
  const results = await mapPool(defenses, CONCURRENCY, async (d): Promise<LinkResult> => {
    if (!d.options.length) return { id: d.id, attackId: null, confidence: 0 };
    const speaker = candidates.find((c) => c.id === d.speakerId);
    const res = await callJev(
      { speaker: speaker?.label ?? d.speakerId, sentence: d.text },
      buildLinkQuestion(d.options)
    );
    usage += res.usage?.input_tokens ?? 0;
    const ans = res.answers.responds_to;
    const idx = ans?.choice?.startsWith('a') ? Number(ans.choice.slice(1)) : -1;
    const ok = idx >= 0 && (ans?.confidence ?? 0) >= LINK_MIN_CONFIDENCE;
    return { id: d.id, attackId: ok ? d.options[idx].id : null, confidence: ans?.confidence ?? 0 };
  }, signal);
  return { mode: 'jev', model: MODEL, inputTokens: usage, results };
}
