import type { CallOptions, ChatInput, ChatResult } from '#lib/server/model-call.ts';

export interface TurnAsk {
  units: { from: number; to: number }[];
}
export interface ExchangeCall extends TurnAsk {
  messages: ChatInput[];
  opts: CallOptions;
}

export const turnAsk = (messages: ChatInput[]): TurnAsk => {
  const last = messages[1].content;
  const text = Array.isArray(last) ? last.at(-1)!.text : last;
  const m = /小段 (\d+) 到 (\d+)；給的單位開頭是 (.+)。$/.exec(text);
  if (!m) return { units: [] };
  const starts = m[3].split('、').map(Number);
  return { units: starts.map((from, k) => ({ from, to: (starts[k + 1] ?? Number(m[2]) + 1) - 1 })) };
};

export function fakeExchangeChat(
  pick: (unit: { from: number; to: number }, k: number, turn: TurnAsk) => Record<string, unknown> = () => ({}),
  cost = 0.001,
) {
  const calls: ExchangeCall[] = [];
  const fn = async (messages: ChatInput[], opts: CallOptions): Promise<ChatResult> => {
    const turn = turnAsk(messages);
    calls.push({ ...turn, messages, opts });
    return {
      content: JSON.stringify({
        units: turn.units.map((u, k) => ({
          from: u.from,
          to: u.to,
          replies: [],
          asks: false,
          setup: null,
          ...pick(u, k, turn),
        })),
      }),
      usage: { cost },
    };
  };
  return { fn, calls };
}

export const pointsAsk = (messages: ChatInput[]): string[][] => {
  const text = String(messages[1].content);
  if (!text.startsWith('這場辯論的線：\n\n# 線\n')) throw new Error(`不是整理討論點的請求：${text.slice(0, 40)}`);
  return text
    .split(/^# 線$/m)
    .slice(1)
    .map((block) =>
      block
        .trim()
        .split('\n')
        .map((line) => line.split(' ')[0]),
    );
};

export interface PointsCall {
  tracks: string[][];
  messages: ChatInput[];
  opts: CallOptions;
}

export function fakePointsChat(title: (track: string[], k: number) => string = (_t, k) => `討論點 ${k + 1}`, cost = 0) {
  const calls: PointsCall[] = [];
  const fn = async (messages: ChatInput[], opts: CallOptions): Promise<ChatResult> => {
    const tracks = pointsAsk(messages);
    calls.push({ tracks, messages, opts });
    return {
      content: JSON.stringify({ points: tracks.map((units, k) => ({ title: title(units, k), units })) }),
      usage: { cost },
    };
  };
  return { fn, calls };
}
