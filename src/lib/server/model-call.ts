import './env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { settingText } from './settings.ts';

export class ModelCallError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export type ContentPart = { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } };
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type ChatInput = { role: 'system' | 'user' | 'assistant'; content: string | ContentPart[] };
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
  extra?: Record<string, unknown>;
  fetchImpl?: FetchLike;
  sleepImpl?: (ms: number, signal?: AbortSignal) => Promise<unknown>;
}

export interface CallOptions {
  signal?: AbortSignal;
  model?: string;
  temperature?: number | null;
  extra?: Record<string, unknown>;
}
export type ChatAdapter = (messages: ChatInput[], opts: CallOptions) => Promise<ChatResult>;

export const mockMode = (): boolean => process.env.MOCK === '1';
export const modelsOn = (): boolean => !mockMode() && hasKey();

const ENDPOINT = process.env.OPENROUTER_ENDPOINT || 'https://openrouter.ai/api/v1/chat/completions';
const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(new ModelCallError('已取消'))), { once: true });
  });

export function hasKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}
export const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5';
export const modelName = (): string => settingText('OPENROUTER_MODEL');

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

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status?: number; json?: () => Promise<any>; text?: () => Promise<string> }>; // eslint-disable-line @typescript-eslint/no-explicit-any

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

let adapter: ChatAdapter = (messages, opts) => chatFull(messages, opts);
export function setModelAdapter(fake: ChatAdapter): () => void {
  const prev = adapter;
  adapter = fake;
  return () => {
    adapter = prev;
  };
}

export interface Checked<T> {
  value?: T | null;
  errors: string[];
}
export interface Asked<T> {
  value: T | null;
  errors: string[];
  requests: number;
  cost: number;
}
export const FIX_PROMPT = '這個回答有問題，請修正後重新輸出完整的 JSON：';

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
