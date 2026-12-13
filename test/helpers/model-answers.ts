import type { ChatInput } from '#lib/server/model-call.ts';
import { pointsAsk, turnAsk } from './exchange-chat.ts';
import { stepOf, textOf } from './model.ts';

const ids = (text: string) => [...text.matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));

export function basicAnswer(messages: ChatInput[]): string | null {
  const step = stepOf(messages);
  const user = messages[1] ? textOf(messages[1]) : '';
  switch (step) {
    case 'split': {
      // 和沒有模型時的退回一樣：測試看到的單位和以前一樣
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
      return JSON.stringify({ turns: n.map((x) => ({ n: x, speaker: null, kind: null })) });
    }
    case 'links':
      return JSON.stringify({
        units: turnAsk(messages).units.map((u) => ({ ...u, replies: [], asks: false, setup: null })),
      });
    case 'recheck':
      return JSON.stringify({ items: [] });
    case 'points':
      return JSON.stringify({ points: pointsAsk(messages).map((units, k) => ({ title: `討論點 ${k + 1}`, units })) });
    default:
      return null;
  }
}

export const openRouterReply = (content: string, cost = 0) =>
  JSON.stringify({ choices: [{ message: { content } }], usage: { cost } });
