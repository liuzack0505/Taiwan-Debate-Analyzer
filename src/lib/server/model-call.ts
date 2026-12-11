// 呼叫語言模型（OpenRouter）的地方：找候選人、講者模型、切分單位、找交鋒、複查、討論點、政見摘要都經過這裡。
// 對外：askChecked（問、檢查答案、答案不對就把它和原因送回去重問、加總花費）、modelsOn / mockMode（什麼時候送請求）、
// setModelAdapter（測試換成假的模型）。裡面：OpenRouter 的金鑰、端點、重試（429 / 5xx / 連不上）、取消。
import './env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { settingText } from './settings.ts';

/** 呼叫模型失敗（網路、金鑰、流量限制、取消）或模型的輸出用不了；status 是回給網頁的 HTTP 狀態 */
export class ModelCallError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

/** 一段文字；cache_control 讓供應商快取到這一段為止的前段（找交鋒把整場逐字稿放在快取的前段） */
export type ContentPart = { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } };
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
/** chatFull 收的訊息：內容可以分成好幾段（標快取用） */
export type ChatInput = { role: 'system' | 'user' | 'assistant'; content: string | ContentPart[] };
/** OpenRouter 回報的用量；cost 是這個請求的花費（美元） */
export interface ChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  cost?: number;
  prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
}
export interface ChatResult {
  content: string;
  usage: ChatUsage;
}
export interface ChatOptions {
  signal?: AbortSignal;
  model?: string;
  /** null：不送 temperature（用模型的預設值）；沒給是 0 */
  temperature?: number | null;
  /** 併進請求的其他欄位（例如 max_tokens） */
  extra?: Record<string, unknown>;
  fetchImpl?: FetchLike;
  sleepImpl?: (ms: number, signal?: AbortSignal) => Promise<unknown>;
}

/** 一次請求的選項（給 adapter 的） */
export interface CallOptions {
  signal?: AbortSignal;
  model?: string;
  temperature?: number | null;
  extra?: Record<string, unknown>;
}
/** 送一次請求、拿回文字和用量的地方：平常是 OpenRouter，測試換成假的 */
export type ChatAdapter = (messages: ChatInput[], opts: CallOptions) => Promise<ChatResult>;

// ---- 什麼時候送請求 ----

/** 模擬模式（MOCK=1）：不送任何要付費的請求（語言模型、Jev、語音辨識） */
export const mockMode = (): boolean => process.env.MOCK === '1';
/** 用 OpenRouter 的步驟要不要送請求：有 OpenRouter 金鑰、不是模擬模式（和 Jev 的金鑰無關） */
export const modelsOn = (): boolean => !mockMode() && hasKey();

// ---- OpenRouter ----

const ENDPOINT = process.env.OPENROUTER_ENDPOINT || 'https://openrouter.ai/api/v1/chat/completions';
const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(new ModelCallError('已取消'))), { once: true });
  });

export function hasKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}
// 文字模型：找候選人、講者模型（turn-names.ts）和政見摘要都用這一個（OPENROUTER_MODEL，沒設就用 Claude Haiku 5.5）。
// 切分單位另外用 SPLIT_MODEL
export const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5';
export const modelName = (): string => settingText('OPENROUTER_MODEL'); // 設定頁存的值，每次呼叫都重新讀

// 模型有時會包 ```json 或前後加文字，取第一個完整的 JSON 物件
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseJsonLoose(raw: unknown): any {
  const s = String(raw || '').trim();
  try {
    return JSON.parse(s);
  } catch {}
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
  throw new Error('回應不是 JSON');
}

/** chat 用到的 fetch：只看 ok、status、json()、text() */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status?: number; json?: () => Promise<any>; text?: () => Promise<string> }>; // eslint-disable-line @typescript-eslint/no-explicit-any

// OpenRouter 的一次請求：文字和用量（一律要求回報花費 usage.cost）。步驟不直接呼叫，走 askChecked
export async function chatFull(
  messages: ChatInput[],
  {
    signal,
    model: modelOption,
    temperature = 0,
    extra,
    fetchImpl = fetch as unknown as FetchLike,
    sleepImpl = sleep,
  }: ChatOptions = {},
): Promise<ChatResult> {
  const key = process.env.OPENROUTER_API_KEY;
  const model = modelOption || modelName();
  if (!key) throw new ModelCallError('缺少 OPENROUTER_API_KEY：請在 .env 設定後重啟伺服器', 503);
  // 只有明確開啟才送 response_format：有些模型不支援，提示詞已要求只輸出 JSON，回應也會寬鬆解析
  const body = JSON.stringify({
    model,
    messages,
    ...(temperature === null ? {} : { temperature }),
    usage: { include: true },
    ...extra,
    ...(process.env.OPENROUTER_JSON_MODE === '1' ? { response_format: { type: 'json_object' } } : {}),
    // 進階：OPENROUTER_EXTRA_BODY='{"reasoning":{"enabled":false}}' 之類，直接併進請求（換模型實驗用）
    ...(process.env.OPENROUTER_EXTRA_BODY ? JSON.parse(process.env.OPENROUTER_EXTRA_BODY) : {}),
  });
  let lastErr: ModelCallError | undefined;
  for (let attempt = 0; attempt < 5; attempt++) {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body,
        signal,
      });
    } catch (e) {
      if (signal?.aborted) throw new ModelCallError('已取消');
      lastErr = new ModelCallError(`無法連到 OpenRouter：${(e as Error).message}`);
      await sleepImpl(1000 * 2 ** attempt, signal);
      continue;
    }
    if (res.ok) {
      const j = await res.json!();
      const content = j.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        const ch = j.choices?.[0];
        const why = j.error
          ? JSON.stringify(j.error).slice(0, 200)
          : `finish_reason=${ch?.finish_reason}，輸出 ${j.usage?.completion_tokens ?? '?'} token（其中推理 ${j.usage?.completion_tokens_details?.reasoning_tokens ?? '?'}）`;
        throw new ModelCallError(`模型沒有回傳內容：${why}`);
      }
      return { content, usage: j.usage ?? {} };
    }
    if (res.status === 429 || res.status! >= 500) {
      lastErr = new ModelCallError(`OpenRouter 回傳 ${res.status}（流量限制或暫時故障）`);
      await sleepImpl(1000 * 2 ** attempt + Math.random() * 300, signal);
      continue;
    }
    const detail = await res.text!().catch(() => '');
    throw new ModelCallError(`OpenRouter 回傳 ${res.status}：${detail.slice(0, 300)}`);
  }
  throw lastErr || new ModelCallError('OpenRouter 沒有回應');
}

// ---- adapter：測試可以換成假的 ----

let adapter: ChatAdapter = (messages, opts) => chatFull(messages, opts);
/** 換成假的模型（只給測試用）；回傳換回原本的函式 */
export function setModelAdapter(fake: ChatAdapter): () => void {
  const prev = adapter;
  adapter = fake;
  return () => {
    adapter = prev;
  };
}

// ---- 問、檢查、重問 ----

/** check 的結果：value 是這次答案能用的部分（沒有就不給），errors 空的才算通過 */
export interface Checked<T> {
  value?: T | null;
  errors: string[];
}
export interface Asked<T> {
  /** 最後一個有 value 的答案（都沒有就是 null） */
  value: T | null;
  /** 最後一次答案的問題（空的：通過） */
  errors: string[];
  requests: number;
  /** 這些請求的花費合計（美元，OpenRouter 回報的） */
  cost: number;
}
export const FIX_PROMPT = '這個回答有問題，請修正後重新輸出完整的 JSON：';

/**
 * 問模型、檢查答案。答案不通過（不是 JSON、check 丟錯誤或回傳 errors）就重問，重問時把原本的請求、
 * 模型的錯答案和問題一起送回去（最多 retries 次）。請求本身失敗（金鑰、網路、流量限制、取消）是 ModelCallError，
 * 直接丟出去，不當成錯答案重問。各步驟自己決定答案最後還是不通過時怎麼辦
 */
export async function askChecked<T>({
  messages,
  check,
  retries = 1,
  signal,
  model,
  request,
}: {
  messages: ChatInput[];
  check: (json: any, content: string) => Checked<T>;
  retries?: number;
  signal?: AbortSignal;
  model?: string;
  request?: Pick<CallOptions, 'temperature' | 'extra'>;
}): Promise<Asked<T>> {
  // eslint-disable-line @typescript-eslint/no-explicit-any
  let send = messages;
  let value: T | null = null;
  let errors = ['沒有回答'];
  let requests = 0;
  let cost = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new ModelCallError('已取消');
    const { content, usage } = await adapter(send, { signal, model, ...request });
    requests++;
    cost += usage?.cost ?? 0;
    let json: unknown;
    try {
      json = parseJsonLoose(content);
    } catch (e) {
      errors = [`不是 JSON：${(e as Error).message}`];
    }
    if (json !== undefined) {
      try {
        const r = check(json, content);
        errors = r.errors;
        if (r.value != null) value = r.value;
      } catch (e) {
        if (e instanceof ModelCallError) throw e;
        errors = [(e as Error).message];
      }
    }
    if (!errors.length) break;
    send = [
      ...messages,
      { role: 'assistant', content },
      { role: 'user', content: `${FIX_PROMPT}\n${errors.slice(0, 40).join('\n')}` },
    ];
  }
  return { value, errors, requests, cost };
}
