// 假的「找回應連結」模型：讀請求裡這一輪的單位編號，回答每個單位都沒有上層（或用 pick 選上層）；記下每個請求
import type { ChatInput, ChatResult } from '../../src/lib/server/speakers.ts';

export interface LinkCall {
  messages: ChatInput[];
  ids: string[];
  opts: Record<string, unknown>;
}

/** 請求最後一段文字裡「單位 s1、s2。」的編號 */
export const turnIds = (messages: ChatInput[]): string[] => {
  const last = messages[1].content;
  const text = Array.isArray(last) ? last.at(-1)!.text : last;
  return /單位 (.+)。$/.exec(text)?.[1].split('、') ?? [];
};

export function fakeLinkChat(pick: (id: string) => string[] = () => [], cost = 0.001) {
  const calls: LinkCall[] = [];
  const fn = async (messages: ChatInput[], opts: Record<string, unknown>): Promise<ChatResult> => {
    const ids = turnIds(messages);
    calls.push({ messages, ids, opts });
    return { content: JSON.stringify({ units: ids.map((id) => ({ id, parents: pick(id) })) }), usage: { cost } };
  };
  return { fn, calls };
}
