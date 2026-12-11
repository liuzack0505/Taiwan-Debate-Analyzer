// 假 OpenRouter 用的「最小但能用」的答案：分析的每一步（切分單位、講者模型、找交鋒、複查、討論點）各回一個通過檢查的答案，
// 測試只想看別的步驟（找候選人、政見摘要、語音辨識）時，分析照樣能做完。不是這幾步的請求回 null，交給測試自己的假模型
import type { ChatInput } from '#lib/server/model-call.ts';
import { pointsAsk, turnAsk } from './exchange-chat.ts';
import { stepOf, textOf } from './model.ts';

const ids = (text: string) => [...text.matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));

export function basicAnswer(messages: ChatInput[]): string | null {
  const step = stepOf(messages);
  const user = messages[1] ? textOf(messages[1]) : '';
  switch (step) {
    case 'split': {
      // 一句一個單位（到「。？！」為止），和沒有模型時的退回一樣：測試看到的單位和以前一樣
      const lines = [...user.matchAll(/^(\d+)\|(.*)$/gm)].map((m) => ({ id: Number(m[1]), text: m[2] }));
      const units: number[][] = [];
      let from: number | null = null;
      lines.forEach((l, k) => {
        from ??= l.id;
        if (/[。？！?!]$/.test(l.text) || k === lines.length - 1) units.push([from, l.id]), (from = null);
      });
      return JSON.stringify({ units });
    }
    case 'turns': {
      const n = ids(user.split('要判斷的說話段')[1] ?? user);
      return JSON.stringify({ turns: n.map((x) => ({ n: x, speaker: null, kind: null })) }); // 都不知道是誰
    }
    case 'links':
      return JSON.stringify({
        units: turnAsk(messages).units.map((u) => ({ ...u, replies: [], asks: false, setup: null })),
      }); // 都沒有連線
    case 'recheck':
      return JSON.stringify({ items: [] }); // 都不改（留著 Jev 的答案）
    case 'points':
      return JSON.stringify({ points: pointsAsk(messages).map((units, k) => ({ title: `討論點 ${k + 1}`, units })) }); // 一條線一個討論點
    default:
      return null;
  }
}

/** 包成 OpenRouter 的回應 */
export const openRouterReply = (content: string, cost = 0) =>
  JSON.stringify({ choices: [{ message: { content } }], usage: { cost } });
