// 討論點（回應連結之後的階段）：整場逐字稿送一次請求給語言模型（和回應連結同一個模型），
// 請模型把談同一件具體的事的單位放在一起、給一個標題。一個單位可以在好幾個討論點。
// 回答要通過檢查（單位存在、不是略過的內容；主持人和媒體的單位只有提問可以放；每個討論點有標題、兩個單位以上、兩位說話者以上），
// 不通過就把原因告訴模型重問一次，還是不通過就留下通過檢查的部分。回答不是 JSON：分析失敗，接續時再做。
// 2026-11-13 在 TVBS 那場試過（experiment.md）：一次請求、約 80 秒；要限制推理的 token，不然輸出全部是推理、回答被截斷。
// scripts/measure-points.ts 用這一支印出一場的討論點。
import type { Point } from '../shared/types.ts';
import { linkIndex, linkModel, type LinkChatFn, type LinkIndex } from './reply-links.ts';
import { chatFull, parseJsonLoose, SpeakerError } from './speakers.ts';

// 測試可以換掉真的模型呼叫
export const deps: { chatFn: LinkChatFn } = { chatFn: chatFull };
/** 不送 temperature；輸出最多 40000 token，其中推理最多 12000；要 OpenRouter 回報花費 */
export const POINT_REQUEST = { temperature: null, extra: { max_tokens: 40000, reasoning: { max_tokens: 12000 }, usage: { include: true } } } as const;
/** 標題最多幾個字（模型給的超過就截掉） */
export const POINT_TITLE_MAX = 20;

export const POINT_SYSTEM = `你要把一場臺灣選舉辯論整理成「討論點」。
使用者會給整場辯論的逐字稿，每行一個單位，格式是「編號|說話者|文字」。主持人和媒體提問人的單位，說話者後面標了（提問）、（背景）或（程序）。

討論點是辯論裡至少兩個人有來有往的一件具體的事：有人提問、攻擊或主張，另一個人回答、反駁或評論同一件事。把談同一件事的單位放在同一個討論點，不管它們隔了多遠、在哪一個段落。

規則：
- 一個討論點只談一件具體的事，例如「國小營養午餐的食安」「松山機場遷移的時程」「市長出席會議的比例」。不要用「教育」「交通」「市政」這種大範圍的主題；同一個大主題下的不同事情（例如都更的整合門檻和都更的資訊揭露）要分成不同的討論點。
- 對話從一件事轉到另一件事時，換一個討論點，即使後面那句是在回應前面那句。
- 主持人或媒體提問人在一輪裡問了好幾個子題時，每個子題是一個討論點：放那個子題的提問單位，和每位候選人回答那個子題的單位。子題都屬於同一個主題也要分開（例如同一輪問都更，「高風險建物的清查」「國外的做法」「住戶談不攏時市府怎麼介入」是三個討論點）。提問單位一次問了好幾個子題，就放進每一個子題的討論點；只是引言、沒有問問題的提問單位，放進它帶出的第一個子題。
- 一個單位真的在談好幾件事（例如一個單位裡回答了兩個子題，或同時反駁兩件事），就放進每一個它在談的討論點。只是順口提到、沒有說內容的事，不要放進那個討論點。大多數單位只屬於一個討論點。
- 只有一個人在談、沒有別人回應的事，不是討論點。只有一個單位的也不是。
- 主持人和媒體提問人的單位，只有標（提問）的可以放進討論點。
- 打招呼、道謝、程序的話、泛泛的批評（例如「你不瞭解市政」而沒有說哪一件事）不放進任何討論點。
- 標題用臺灣的繁體中文，十五個字以內，說出是哪一件事，不要寫誰對誰錯。

只輸出一個 JSON 物件，不要其他文字，例如：
{"points":[{"title":"國小營養午餐的食安","units":["s27","s49","s145"]},{"title":"松山機場遷移的時程","units":["s53","s145","s236"]}]}
討論點依第一個單位的時間排列，每個討論點裡的單位依編號排列。`;

export function buildPointMessages(transcript: string) {
  return [
    { role: 'system' as const, content: POINT_SYSTEM },
    { role: 'user' as const, content: `整場辯論的逐字稿：\n\n${transcript}` },
  ];
}

const isCandidate = (id: string) => /^c\d+$/.test(id);

// 檢查模型的回答：回傳通過檢查的討論點（依第一個單位的時間，編號 p1、p2…）和所有的問題。
// 單位被拿掉之後太小的討論點直接不要，不算要重問的問題
export function validatePoints(raw: unknown, index: LinkIndex): { points: Point[]; errors: string[] } {
  const list = (raw as { points?: unknown })?.points;
  if (!Array.isArray(list)) return { points: [], errors: ['沒有 points 陣列'] };
  const errors: string[] = [];
  const kept: { title: string; units: string[] }[] = [];
  (list as { title?: unknown; units?: unknown }[]).forEach((x, k) => {
    const name = `第 ${k + 1} 個討論點`;
    const title = typeof x?.title === 'string' ? [...x.title.replace(/\s+/g, ' ').trim()].slice(0, POINT_TITLE_MAX).join('') : '';
    if (!title) errors.push(`${name}沒有標題`);
    if (!Array.isArray(x?.units)) {
      errors.push(`${name}沒有 units 陣列`);
      return;
    }
    const units = new Set<string>(); // 同一個討論點裡重複的單位只算一次
    let dropped = false;
    for (const u of x.units) {
      const id = String(u);
      const who = index.speakerOf.get(id);
      if (who === undefined) errors.push(`${name}的 ${id} 不存在`), (dropped = true);
      else if (!isCandidate(who) && index.hostActOf(id) !== 'question') errors.push(`${name}的 ${id} 是主持人或媒體的單位，但不是提問`), (dropped = true);
      else units.add(id);
    }
    if (!title) return;
    const ids = [...units].sort((a, b) => index.pos.get(a)! - index.pos.get(b)!);
    const speakers = new Set(ids.map((id) => index.speakerOf.get(id)));
    if (ids.length < 2 || speakers.size < 2) {
      if (!dropped) errors.push(`${name}「${title}」要有兩個單位以上、兩位說話者以上`);
      return;
    }
    kept.push({ title, units: ids });
  });
  kept.sort((a, b) => index.pos.get(a.units[0])! - index.pos.get(b.units[0])!);
  return { points: kept.map((p, i) => ({ id: `p${i + 1}`, ...p })), errors };
}

export interface PointsResult {
  points: Point[];
  /** 重問之後還是不通過的原因（空的是通過） */
  errors: string[];
  requests: number;
  /** OpenRouter 回報的花費（美元） */
  cost: number;
}

// 最多兩個請求。第二個請求帶上模型的回答和問題；還是不通過就用通過檢查的部分。
// 網路、金鑰、取消、回答被截斷（SpeakerError）直接丟出去：分析失敗，接續時再做這個階段
export async function findPoints(transcript: string, index: LinkIndex, { signal, chatFn = deps.chatFn, model = linkModel(), retries = 1 }: { signal?: AbortSignal; chatFn?: LinkChatFn; model?: string; retries?: number } = {}): Promise<PointsResult> {
  const base = buildPointMessages(transcript);
  let messages: Parameters<LinkChatFn>[0] = base;
  let last: { points: Point[]; errors: string[] } | null = null;
  let parseError = '';
  let cost = 0;
  let requests = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new SpeakerError('已取消');
    const { content, usage } = await chatFn(messages, { signal, model, ...POINT_REQUEST });
    requests++;
    cost += usage?.cost ?? 0;
    let now: { points: Point[]; errors: string[] };
    try {
      now = validatePoints(parseJsonLoose(content), index);
      // 有 points 陣列才算一份可以用的回答；重問的回答更差（沒有陣列）就留前一份
      if (!(now.points.length === 0 && now.errors[0] === '沒有 points 陣列' && last)) last = now;
      parseError = '';
    } catch (e) {
      parseError = `不是 JSON：${(e as Error).message}`;
      now = { points: [], errors: [parseError] };
    }
    if (!now.errors.length) break;
    messages = [...base, { role: 'assistant', content }, { role: 'user', content: `這個回答有問題，請修正後重新輸出完整的 JSON：\n${now.errors.slice(0, 40).join('\n')}` }];
  }
  if (!last) throw new SpeakerError(`整理討論點時，模型的輸出無法使用：${parseError}`);
  return { ...last, requests, cost };
}

export { linkIndex };
