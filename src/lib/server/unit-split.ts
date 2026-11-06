// 第 4 版單位：每一輪發言送一次請求給語言模型（OpenRouter），把句子分組成「一件事一個單位」：
// 一個問題（含它的幾個面向）、一個主張或一個回答。單位只能在 cue 的邊界開始，文字一個字都不改。
// 結果要剛好依序蓋住這一輪的每個 cue，不對就把原因告訴模型重問一次，還是不對（或沒有金鑰、模型失敗）就退回「一句一個單位」。
import './env.ts';
import type { Cue, SpeakerId } from '../shared/types.ts';
import { splitTurns, type SplitTurn } from '../shared/units.ts';
import { isMock, mapPool } from './jev.ts';
import type { SummaryChatFn } from './policy-summary.ts';
import { chat, parseJsonLoose, SpeakerError, type ChatMessage } from './speakers.ts';
import { DEFAULT_TEXT_MODEL, settingNum, settingText } from './settings.ts';

// 切單位的模型：SPLIT_MODEL，沒設就用 Claude Haiku 5.5（整場辯論量測 F1 約 0.73，每場約 US$0.03、每輪約 8 秒；見 add-questioning-and-cross-exam-analysis 的 design.md）。
// 和政見摘要、找候選人的模型分開設定
export const DEFAULT_SPLIT_MODEL = DEFAULT_TEXT_MODEL;
export const splitModel = (): string => settingText('SPLIT_MODEL');
/** 同時切幾輪（設定頁的「同時切分的輪數」）；每一步開始時讀一次 */
export const splitConcurrency = (): number => settingNum('UNIT_SPLIT_CONCURRENCY');
export { splitTurns, type SplitTurn } from '../shared/units.ts';

// 測試可以換掉真的模型呼叫
export const deps: { chatFn: SummaryChatFn } = { chatFn: chat };

export function buildSplitMessages(turn: SplitTurn, cues: Cue[], speakerLabel: string): ChatMessage[] {
  const system = `你要把一位講者的一輪發言，切成「單位」。一個單位只做一件事：
- 一個問題：包括它的背景和幾個面向。只有在回答的人可以只回答其中一部分、跳過其他部分時，才把問題分成幾個單位；只是同一個問題的不同面向（例如連續問「會不會更方便？會不會更安全？」）就是一個單位。
- 一個主張或說明：講同一個重點的好幾句話是一個單位（例如一個例子講了四句）。
- 一個回答或論證：一個重點連同它的理由、例子、數據和結論是一個單位，不要把論證的步驟分開（例如「我們會加蓋托育中心，因為家長等不到名額，去年排隊的有三千人，所以這是第一優先」是一個單位）。只有在講者換到另一個重點或另一項政策，或從為自己辯護轉成攻擊對方時，才切開新的單位。
- 問候、感謝、開場或結尾的客套話可以是自己的一個單位。
同一句話裡如果先評論對方、再提出新的問題，評論和問題要分開。

發言已經切成很多小段，每段一行，格式是「編號|文字」。單位只能在段和段之間切開，不能切在一段的中間，也不能改任何文字。
只輸出一個 JSON 物件，不要其他文字：{"units":[[第一段的編號,最後一段的編號],...]}
單位要依序排列，第一個單位從第一段開始，每個單位從上一個單位的下一段開始，最後一個單位在最後一段結束。`;
  const lines = turn.cues.map((i) => `${i}|${cues[i].text.trim()}`).join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: `講者：${speakerLabel}\n\n發言（共 ${turn.cues.length} 段）：\n${lines}` },
  ];
}

// 檢查模型的分組：要依序、不重複、不跳過地蓋住這一輪的每一段。回傳每個單位開頭的 cue 編號；不對就丟出原因
export function validateSplit(raw: unknown, turn: SplitTurn): number[] {
  const units = (raw as { units?: unknown })?.units;
  if (!Array.isArray(units) || !units.length) throw new Error('沒有 units 陣列');
  const pos = new Map(turn.cues.map((c, k) => [c, k]));
  let next = 0;
  const starts: number[] = [];
  for (const u of units) {
    if (!Array.isArray(u) || u.length !== 2 || !u.every((x) => Number.isInteger(x))) throw new Error(`單位的格式要是 [開始, 結束]：${JSON.stringify(u)}`);
    const a = pos.get(u[0]);
    const b = pos.get(u[1]);
    if (a === undefined || b === undefined) throw new Error(`編號 ${JSON.stringify(u)} 不在這一輪發言裡`);
    if (a !== next) throw new Error(`單位 ${JSON.stringify(u)} 應該從第 ${turn.cues[next]} 段開始（不能跳過或重複）`);
    if (b < a) throw new Error(`單位 ${JSON.stringify(u)} 的結束在開始之前`);
    starts.push(u[0]);
    next = b + 1;
  }
  if (next !== turn.cues.length) throw new Error(`最後一個單位要在第 ${turn.cues.at(-1)} 段結束`);
  return starts;
}

/** 一輪發言的單位開頭；fallback 表示用了「一句一個單位」 */
export interface TurnSplit {
  starts: number[];
  fallback: boolean;
}

export async function splitTurn(turn: SplitTurn, cues: Cue[], speakerLabel: string, { signal, chatFn = deps.chatFn, retries = 1, model = splitModel() }: { signal?: AbortSignal; chatFn?: SummaryChatFn; retries?: number; model?: string } = {}): Promise<TurnSplit> {
  if (turn.cues.length < 2) return { starts: [...turn.cues.slice(0, 1)], fallback: false }; // 只有一段：不用問
  const messages = buildSplitMessages(turn, cues, speakerLabel);
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new SpeakerError('已取消');
    try {
      return { starts: validateSplit(parseJsonLoose(await chatFn(messages, { signal, model })), turn), fallback: false };
    } catch (e) {
      if (signal?.aborted) throw new SpeakerError('已取消');
      if (e instanceof SpeakerError) break; // 網路、金鑰這類問題：不重問，直接退回
      messages.push({ role: 'user', content: `上一個回應無法使用：${(e as Error).message}。請依格式重新輸出完整 JSON。` });
    }
  }
  return { starts: turn.sentenceStarts, fallback: true };
}

/** 整份逐字稿的分組（存進分析的 groups） */
export interface SplitResult {
  groups: number[];
  turns: number;
  fallback: number;
  model: string | null;
}

// 模擬模式或沒有 OpenRouter 金鑰：每一輪都用「一句一個單位」
export const canSplit = () => !isMock() && Boolean(process.env.OPENROUTER_API_KEY);

export async function splitAll(cues: Cue[], who: SpeakerId[], labelOf: (id: SpeakerId) => string, { signal, onProgress }: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void | Promise<void> } = {}): Promise<SplitResult> {
  const turns = splitTurns(cues, who);
  const asked = turns.filter((t) => t.cues.length > 1);
  if (!canSplit()) return { groups: turns.flatMap((t) => t.sentenceStarts), turns: asked.length, fallback: asked.length, model: null };
  let done = 0;
  await onProgress?.(0, turns.length);
  const results = await mapPool(
    turns,
    splitConcurrency(),
    async (t) => {
      const r = await splitTurn(t, cues, labelOf(t.speaker), { signal });
      await onProgress?.(++done, turns.length);
      return r;
    },
    signal
  );
  if (signal?.aborted) throw Object.assign(new Error('已取消'), { cancelled: true });
  return {
    groups: results.flatMap((r, k) => r?.starts ?? turns[k].sentenceStarts),
    turns: asked.length,
    fallback: results.filter((r, k) => turns[k].cues.length > 1 && (!r || r.fallback)).length,
    model: splitModel(),
  };
}
