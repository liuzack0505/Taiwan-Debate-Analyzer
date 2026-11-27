// 測試用的假模型：裝在 model-call.ts 的 adapter 上（所有呼叫語言模型的步驟都經過那裡），記下每個請求。
// handler 回字串（沒有花費）或 { content, usage }；用完要 restore
import { setModelAdapter, type CallOptions, type ChatInput, type ChatResult } from '../../src/lib/server/model-call.ts';

export interface FakeCall {
  messages: ChatInput[];
  opts: CallOptions;
}
export type FakeHandler = (messages: ChatInput[], opts: CallOptions, k: number) => string | ChatResult | Promise<string | ChatResult>;

export function fakeModel(handler: FakeHandler): { calls: FakeCall[]; restore: () => void } {
  const calls: FakeCall[] = [];
  const restore = setModelAdapter(async (messages, opts) => {
    calls.push({ messages, opts });
    const r = await handler(messages, opts, calls.length - 1);
    return typeof r === 'string' ? { content: r, usage: {} } : r;
  });
  return { calls, restore };
}

/** 訊息的文字（內容分段時接起來） */
export const textOf = (m: ChatInput): string => (typeof m.content === 'string' ? m.content : m.content.map((p) => p.text).join(''));

/** run 跑的時候裝著假模型，跑完（成功或失敗）換回原本的 */
export async function usingModel<T>(handler: FakeHandler, run: () => Promise<T>): Promise<T> {
  const f = fakeModel(handler);
  try {
    return await run();
  } finally {
    f.restore();
  }
}

/** 請求是哪一步的：看系統提示的開頭（每一步的提示不一樣） */
export type ModelStep = 'split' | 'turns' | 'candidates' | 'summary' | 'links' | 'recheck' | 'points';
const STEP_MARKS: [ModelStep, string][] = [
  ['split', '你要把一位講者的一輪發言，切成「單位」'],
  ['turns', '你要判斷一場選舉辯論（或政見發表會）轉錄稿裡，每個「說話段」是誰在說話'],
  ['candidates', '你要從政見發表會（或候選人辯論）的資料裡找出「候選人是誰」'],
  ['summary', '你要整理一位候選人在政見發表會上說的政見'],
  ['links', '你的工作是讓沒有看這場辯論的人看得出來：每一段話是對著哪一段話說的'],
  ['recheck', '你要重新判斷一場臺灣選舉辯論裡'],
  ['points', '你的工作是讓沒有看這場辯論的人看得出來：這場辯論爭了哪些事'],
];
export const stepOf = (messages: ChatInput[]): ModelStep | null => {
  const system = messages[0] ? textOf(messages[0]) : '';
  return STEP_MARKS.find(([, mark]) => system.includes(mark))?.[0] ?? null;
};

/**
 * 一個假模型，依請求是哪一步交給 routes 裡那一步的假模型；routes 可以隨時換。
 * 沒有給的步驟：像沒有金鑰一樣失敗（ModelCallError），所以測試不會不小心送出請求
 */
export function routeModel(routes: Partial<Record<ModelStep, FakeHandler>>): FakeHandler {
  return async (messages, opts, k) => {
    const step = stepOf(messages);
    const handler = step ? routes[step] : undefined;
    if (!handler) {
      const { ModelCallError } = await import('../../src/lib/server/model-call.ts');
      throw new ModelCallError(`測試沒有給「${step ?? '不認得的'}」這一步的假模型`, 503);
    }
    return handler(messages, opts, k);
  };
}
