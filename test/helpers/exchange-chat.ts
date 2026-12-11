// 假的「整理討論點」模型在最下面（fakePointsChat）。
// 假的「找交鋒」模型：讀請求裡這一輪的 cue 範圍和單位開頭，回答每個單位的連線（預設都沒有連線，或用 pick 決定）；記下每個請求
import type { CallOptions, ChatInput, ChatResult } from '#lib/server/model-call.ts';

export interface TurnAsk {
  /** 這一輪每個單位的 cue 範圍 */
  units: { from: number; to: number }[];
}
export interface ExchangeCall extends TurnAsk {
  messages: ChatInput[];
  opts: CallOptions;
}

/** 請求最後一段文字「…小段 2 到 9；給的單位開頭是 2、5。」裡的單位 */
export const turnAsk = (messages: ChatInput[]): TurnAsk => {
  const last = messages[1].content;
  const text = Array.isArray(last) ? last.at(-1)!.text : last;
  const m = /小段 (\d+) 到 (\d+)；給的單位開頭是 (.+)。$/.exec(text);
  if (!m) return { units: [] };
  const starts = m[3].split('、').map(Number);
  return { units: starts.map((from, k) => ({ from, to: (starts[k + 1] ?? Number(m[2]) + 1) - 1 })) };
};

/** pick：這一輪的第 k 個單位的連線（replies、asks、setup；指的是 cue）。沒有給的欄位是「沒有」：replies []、asks false、setup null */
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

// ---- 整理討論點的請求（discussion-points.ts 的 issuePoints） ----

/** 請求裡的線：每條線的單位編號。使用者訊息是「這場辯論的線：」，每條線一行「# 線」，接著每個單位一行「編號 說話者｜文字」 */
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

/** 假的「整理討論點」模型：每條線是一個討論點（{"points":[{"title","units"}]}），標題是 title(線, 第幾條)；記下每個請求 */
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
