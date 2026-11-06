// 講者模型：讀說話者辨識的每個說話段（時間、第幾段音訊、說話者編號、文字），加上候選人、主持人和影片說明，
// 判斷每個說話段是誰（候選人、主持人或其他人）和它是哪一種段落（申論、提問、交叉詰問）。
// 答案不能用（不是已知的講者、少了編號）就當成不知道，交給使用者選。沒有金鑰或模擬模式不送任何請求。
import './env.ts';
import { SECTION_KINDS, type SectionKind } from '../shared/exchanges.ts';
import { fmtTime, MOD, OTHER } from '../shared/segment.ts';
import type { Candidate, Cue, Mark, VoiceSegment } from '../shared/types.ts';
import { isMock, mapPool } from './jev.ts';
import type { SummaryChatFn } from './policy-summary.ts';
import { chat, parseJsonLoose, SpeakerError, type ChatMessage } from './speakers.ts';
import { SPLIT_CONCURRENCY } from './unit-split.ts';
import { marksFromTurns, voiceTurns, type TurnName, type VoiceTurn } from './voices.ts';

// 講者模型：TURN_MODEL，沒設就用 Claude Haiku 5.5
export const DEFAULT_TURN_MODEL = 'anthropic/claude-haiku-5.5';
export const turnModel = (): string => process.env.TURN_MODEL || DEFAULT_TURN_MODEL;
/** 一次請求的說話段數；前一批的最後幾段一起送，當作上下文 */
export const TURN_BATCH = 40;
export const TURN_CONTEXT = 5;
/** 每個說話段最多送多少字（頭尾都留：交棒常在結尾、自我介紹在開頭） */
export const TURN_TEXT_MAX = 300;

// 測試可以換掉真的模型呼叫
export const deps: { chatFn: SummaryChatFn } = { chatFn: chat };
export const canName = () => !isMock() && Boolean(process.env.OPENROUTER_API_KEY);

type Named = Pick<Candidate, 'id' | 'name'>;

const clip = (s: string) => (s.length > TURN_TEXT_MAX ? `${s.slice(0, 200)}…${s.slice(-(TURN_TEXT_MAX - 200))}` : s);
const line = (t: VoiceTurn, n: number) => `${n}|${fmtTime(t.start)}|第${t.piece}段音訊-說話者${t.voice}|${clip(t.text.trim())}`;

export function buildTurnMessages({ batch, from, context, candidates, moderator, description }: { batch: VoiceTurn[]; from: number; context: VoiceTurn[]; candidates: Named[]; moderator: string | null; description?: string | null }): ChatMessage[] {
  const who = candidates.map((c) => `${c.id}：${c.name}`).join('\n');
  const system = `你要判斷一場選舉辯論（或政見發表會）轉錄稿裡，每個「說話段」是誰在說話，以及它屬於哪一種段落。
說話段來自語音辨識的說話者分段：音訊切成約兩分鐘一段，每一段裡同一個「說話者編號」一定是同一個人；但編號在每一段音訊都重新開始，不同段的同一個編號不一定是同一個人。語音辨識常把名字寫錯（例如「沈伯陽」是沈伯洋）。
講者只能是：
${who || '（沒有候選人）'}
mod：主持人（包括第二位主持人；主持人常點名交棒，例如「請沈伯洋先生回答」，下一個說話的人就是被點名的人）
other：其他人（例如媒體提問人、來賓）；不確定是誰就用 null
段落種類只能是：
statement：申論、結論、開場或結尾的發言（一位候選人連續發言，沒有人向他提問）
question：主持人或媒體提問、候選人回答的時段（包括主持人的提問和交棒）
cross：交叉詰問（候選人互相提問和回答，包括主持人在中間的交棒）
只輸出一個 JSON 物件，不要其他文字：{"turns":[{"n":編號,"speaker":"講者","kind":"種類"},...]}，每個要判斷的說話段一筆。`;
  const desc = String(description || '').trim().slice(0, 3000);
  const ctx = context.length ? `前文（不用回答）：\n${context.map((t, k) => line(t, from - context.length + k)).join('\n')}\n\n` : '';
  const user = `${moderator ? `主持人：${moderator}\n` : ''}${desc ? `影片說明：\n${desc}\n\n` : ''}${ctx}要判斷的說話段（共 ${batch.length} 段，格式是「編號|時間|音訊段-說話者編號|文字」）：\n${batch.map((t, k) => line(t, from + k)).join('\n')}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

// 模型的答案 → 每個編號的講者和種類；不認得的講者或種類當成 null。格式不對（不是陣列）就丟出原因
export function validateNames(raw: unknown, numbers: number[], speakerIds: string[]): TurnName[] {
  const list = (raw as { turns?: unknown })?.turns;
  if (!Array.isArray(list)) throw new Error('沒有 turns 陣列');
  const allowed = new Set([MOD, OTHER, ...speakerIds]);
  const byN = new Map<number, TurnName>();
  for (const x of list as { n?: unknown; speaker?: unknown; kind?: unknown }[]) {
    if (!Number.isInteger(x?.n)) continue;
    const speaker = typeof x.speaker === 'string' && allowed.has(x.speaker) ? x.speaker : null;
    const kind = typeof x.kind === 'string' && (SECTION_KINDS as string[]).includes(x.kind) ? (x.kind as SectionKind) : null;
    byN.set(x.n as number, { speaker, kind });
  }
  if (!numbers.some((n) => byN.has(n))) throw new Error('沒有任何一個要判斷的編號');
  return numbers.map((n) => byN.get(n) ?? { speaker: null, kind: null });
}

const nothing = (k: number): TurnName[] => Array.from({ length: k }, () => ({ speaker: null, kind: null }));

export interface NamedTurns {
  names: TurnName[];
  model: string | null;
  /** 沒有答案的批次數 */
  failed: number;
}

export async function nameTurns({ turns, candidates, moderator, description, signal, onProgress, chatFn = deps.chatFn, retries = 1 }: { turns: VoiceTurn[]; candidates: Named[]; moderator: string | null; description?: string | null; signal?: AbortSignal; onProgress?: (done: number, total: number) => void | Promise<void>; chatFn?: SummaryChatFn; retries?: number }): Promise<NamedTurns> {
  if (!turns.length || !canName()) return { names: nothing(turns.length), model: null, failed: 0 };
  const starts = Array.from({ length: Math.ceil(turns.length / TURN_BATCH) }, (_, b) => b * TURN_BATCH);
  const ids = candidates.map((c) => c.id);
  let done = 0;
  let failed = 0;
  await onProgress?.(0, starts.length);
  const results = await mapPool(
    starts,
    SPLIT_CONCURRENCY,
    async (from) => {
      const batch = turns.slice(from, from + TURN_BATCH);
      const numbers = batch.map((_, k) => from + k);
      const messages = buildTurnMessages({ batch, from, context: turns.slice(Math.max(0, from - TURN_CONTEXT), from), candidates, moderator, description });
      let out: TurnName[] | null = null;
      for (let attempt = 0; attempt <= retries && !out; attempt++) {
        if (signal?.aborted) break;
        try {
          out = validateNames(parseJsonLoose(await chatFn(messages, { signal, model: turnModel() })), numbers, ids);
        } catch (e) {
          if (signal?.aborted || e instanceof SpeakerError) break; // 網路、金鑰這類問題：不重問
          messages.push({ role: 'user', content: `上一個回應無法使用：${(e as Error).message}。請依格式重新輸出完整 JSON。` });
        }
      }
      if (!out) failed++;
      await onProgress?.(++done, starts.length);
      return out ?? nothing(batch.length);
    },
    signal
  );
  return { names: results.flatMap((r, b) => r ?? nothing(turns.slice(starts[b], starts[b] + TURN_BATCH).length)), model: turnModel(), failed };
}

/** 建議的換人點，和每一輪開頭的段落種類（cue → 種類） */
export interface TurnSuggestions {
  marks: Mark[];
  kinds: Map<number, SectionKind>;
}

// 說話者辨識 → 說話段 → 講者模型給名字和種類 → 換人點。沒有說話段就沒有建議
export async function suggestTurns({ voices, cues, candidates = [], moderator = null, description = null, signal, onProgress }: { voices?: VoiceSegment[] | null; cues: Pick<Cue, 'start'>[]; candidates?: Named[]; moderator?: string | null; description?: string | null; signal?: AbortSignal; onProgress?: (done: number, total: number) => void | Promise<void> }): Promise<TurnSuggestions> {
  const turns = voiceTurns(voices);
  if (!turns.length || !cues.length) return { marks: [], kinds: new Map() };
  const { names } = await nameTurns({ turns, candidates, moderator, description, signal, onProgress });
  return marksFromTurns({ turns, names, cues });
}
