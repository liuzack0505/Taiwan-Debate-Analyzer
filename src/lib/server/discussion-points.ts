// 這個檔案的後半（issuePoints）是分析用的討論點階段。前半是舊的「每條線一個標題」（titlePoints），分析已經不呼叫，只有測試用。
// 討論線的標題：討論線是用連線連在一起的單位（shared/exchanges.ts 的 tracks），這裡不決定誰在哪一條線。
// 兩個單位以上的線送一次請求給語言模型（和找連線同一個模型），每條線要一個標題。只有一個單位的線（沒有人回答的問題）不問：標題是它開頭的字。
// 回答要通過檢查（每條線都有標題），不通過就把原因告訴模型重問一次，還是沒有標題的線用它第一個單位開頭的字。回答不是 JSON：分析失敗，接續時再做。
import { preview } from '../shared/explore.ts';
import type { Point, Sentence } from '../shared/types.ts';
import { exchangeModel, type ChatFn } from './exchanges.ts';
import { chatFull, parseJsonLoose, SpeakerError } from './speakers.ts';

// 測試可以換掉真的模型呼叫
export const deps: { chatFn: ChatFn } = { chatFn: chatFull };
/** 不送 temperature；輸出最多 12000 token，其中推理最多 4000（不限制的話輸出會全部是推理、回答被截斷）；要 OpenRouter 回報花費 */
export const POINT_REQUEST = { temperature: null, extra: { max_tokens: 12000, reasoning: { max_tokens: 4000 }, usage: { include: true } } } as const;
/** 標題最多幾個字（模型給的超過就截掉） */
export const POINT_TITLE_MAX = 20;
/** 一條線給模型看的字數上限：太長的單位只給開頭和結尾 */
const UNIT_CHARS = 400;

export const POINT_SYSTEM = `你是辯論分析師。使用者會給一場辯論裡的幾條「討論線」。
一條討論線是一串互相回應的話：有人提出問題或指控，對方回應，雙方再往下談。
每條線開頭一行「# 線 t3」，接著每個單位一行「說話者|文字」，依時間。

請給每條線一個標題，讓沒有看辯論的人一眼知道這條線在爭什麼。
- 說出爭論的事，不寫誰對誰錯。
- 一條線談了好幾件事時，標題說最主要的一兩件。
- 兩條線談同一個議題時，標題要看得出它們的差別。
- 臺灣的繁體中文，十五個字以內。

只輸出一個 JSON 物件，不要其他文字：
{"titles":{"t3":"…","t7":"…"}}`;

type TextUnit = Pick<Sentence, 'id' | 'speaker' | 'text'>;
const cut = (t: string) => {
  const c = [...t.replace(/\n/g, ' ')];
  return c.length > UNIT_CHARS ? `${c.slice(0, UNIT_CHARS / 2).join('')}……${c.slice(-UNIT_CHARS / 2).join('')}` : c.join('');
};
/** 線在請求裡的編號：t 加上第幾條（從 1 算） */
const trackName = (k: number) => `t${k + 1}`;

/** 給模型的討論線清單（tracks：要標題的線，每條是單位的編號） */
export function pointInput(tracks: string[][], units: TextUnit[], nameOf: (speaker: string) => string): string {
  const byId = new Map(units.map((u) => [u.id, u]));
  return tracks.map((t, k) => [`# 線 ${trackName(k)}`, ...t.map((id) => `${nameOf(byId.get(id)!.speaker)}|${cut(byId.get(id)!.text)}`)].join('\n')).join('\n\n');
}

export function buildPointMessages(input: string) {
  return [
    { role: 'system' as const, content: POINT_SYSTEM },
    { role: 'user' as const, content: `這場辯論的討論線：\n\n${input}` },
  ];
}

// 檢查模型的回答：每條線的標題（去掉多的空白、截到上限），和所有的問題
export function validateTitles(raw: unknown, count: number): { titles: (string | null)[]; errors: string[] } {
  const got = (raw as { titles?: unknown })?.titles;
  if (!got || typeof got !== 'object' || Array.isArray(got)) return { titles: Array.from({ length: count }, () => null), errors: ['沒有 titles 物件'] };
  const errors: string[] = [];
  const titles = Array.from({ length: count }, (_, k) => {
    const v = (got as Record<string, unknown>)[trackName(k)];
    const title = typeof v === 'string' ? [...v.replace(/\s+/g, ' ').trim()].slice(0, POINT_TITLE_MAX).join('') : '';
    if (!title) errors.push(`線 ${trackName(k)} 沒有標題`);
    return title || null;
  });
  return { titles, errors };
}

// 做成要存的討論線：依第一個單位的時間，編號 p1、p2…；沒有標題的用第一個單位開頭的字
export function finishPoints(tracks: string[][], titleOf: (track: string[]) => string | null | undefined, units: TextUnit[]): Point[] {
  const text = new Map(units.map((u) => [u.id, u.text]));
  return tracks.map((t, i) => ({ id: `p${i + 1}`, title: titleOf(t) || preview(text.get(t[0]) ?? '', 15), units: [...t] }));
}

/** 沒有模型（模擬模式或沒有金鑰）：標題都是第一個單位開頭的字 */
export const plainPoints = (tracks: string[][], units: TextUnit[]): Point[] => finishPoints(tracks, () => null, units);

export interface PointsResult {
  points: Point[];
  /** 重問之後還是不通過的原因（空的是通過） */
  errors: string[];
  requests: number;
  /** OpenRouter 回報的花費（美元） */
  cost: number;
}

// 最多兩個請求。第二個請求帶上模型的回答和問題；還是沒有標題的線用開頭的字。沒有兩個單位以上的線就不送請求。
// 網路、金鑰、取消、回答被截斷（SpeakerError）直接丟出去：分析失敗，接續時再做這個階段
export async function titlePoints(tracks: string[][], units: TextUnit[], nameOf: (speaker: string) => string, { signal, chatFn = deps.chatFn, model = exchangeModel(), retries = 1 }: { signal?: AbortSignal; chatFn?: ChatFn; model?: string; retries?: number } = {}): Promise<PointsResult> {
  const asked = tracks.filter((t) => t.length > 1);
  if (!asked.length) return { points: plainPoints(tracks, units), errors: [], requests: 0, cost: 0 };
  const base = buildPointMessages(pointInput(asked, units, nameOf));
  let messages: Parameters<ChatFn>[0] = base;
  let titles: (string | null)[] | null = null;
  let errors: string[] = [];
  let cost = 0;
  let requests = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new SpeakerError('已取消');
    const { content, usage } = await chatFn(messages, { signal, model, ...POINT_REQUEST });
    requests++;
    cost += usage?.cost ?? 0;
    try {
      const now = validateTitles(parseJsonLoose(content), asked.length);
      // 重問的回答更差（沒有物件）就留前一份
      if (!(now.errors[0] === '沒有 titles 物件' && titles)) (titles = now.titles), (errors = now.errors);
    } catch (e) {
      errors = [`不是 JSON：${(e as Error).message}`];
    }
    if (!errors.length) break;
    messages = [...base, { role: 'assistant', content }, { role: 'user', content: `這個回答有問題，請修正後重新輸出完整的 JSON：\n${errors.slice(0, 40).join('\n')}` }];
  }
  if (!titles) throw new SpeakerError(`給討論線標題時，模型的輸出無法使用：${errors[0] ?? ''}`);
  const got = new Map(asked.map((t, k) => [t, titles![k]]));
  return { points: finishPoints(tracks, (t) => got.get(t), units), errors, requests, cost };
}

// ---- 依議題分討論點（分析用的就是這個） ----
// 連線接成的線常常一次談好幾件事（一段話回了三個問題）。這裡請模型讀全部的線，說出談了哪些事，每件事是一個討論點，
// 把每個單位放進它在談的討論點（談兩件事的單位放進兩個）。同一件事在兩條線裡談：是同一個討論點。圖還是用連線畫。

export const ISSUE_SYSTEM = `你是辯論分析師。你的工作是讓沒有看這場辯論的人看得出來：這場辯論爭了哪些事，每件事雙方是怎麼一來一往談的。

使用者會給這場辯論裡所有互相回應的話，分成幾條「線」。一條線是用回應接在一起的單位。
每條線開頭一行「# 線」，接著每個單位一行：「編號 說話者｜文字」，後面的（→ s12、s15）是這個單位在回應哪些單位。

請把這些單位整理成「討論點」。一個討論點是一件被爭論的事：一個具體的問題、指控或政策，和雙方針對它說的話。
- 讀者看完一個討論點的單位，應該知道這件事的來龍去脈：誰提出來、對方怎麼回、後來怎麼追問或反駁。
- 一條線談了好幾件事，就分成好幾個討論點。不同的線談同一件事，放進同一個討論點。
- 討論點要具體到讀者說得出「他們在爭什麼」。整場都在談的大範圍（例如「市政」）不是一個討論點。
- 討論點是依「爭的事」分，不是依發言的階段分：不要有「結辯」「總結」「開場」這種討論點。結辯裡回頭講某件事的話，放進那件事的討論點。
- 一個討論點有十五個以上的單位，通常是兩三件事混在一起（例如同一個大題目下的兩個不同問題）：再讀一次，分得出不同的事就分開。
- 一個單位只談一件事，就只放進那一個討論點。一個單位真的談了兩件事（例如一段話回答了兩個問題），才放進兩個。
- 只有一個單位的線是沒有人回答的問題或指控。它談的事在別的討論點裡也談到，就放進那個討論點（讀者才看得到這件事還有一個沒人回答的問題）；沒有，它自己是一個討論點。
- 只是把發言權交給別人、報時間、道謝的單位，放進它前後的話所在的討論點就好，不要為它另開討論點。
- 每個單位至少要在一個討論點裡。
- 標題：說出爭論的事，不寫誰對誰錯；臺灣的繁體中文，十五個字以內；每個標題要看得出和別的討論點的差別。

只輸出一個 JSON 物件，不要其他文字：
{"points":[{"title":"…","units":["s12","s15","s16"]},{"title":"…","units":["s15","s20"]}]}`;

export const ISSUE_REQUEST = { temperature: null, extra: { max_tokens: 24000, reasoning: { max_tokens: 8000 }, usage: { include: true } } } as const;

/** 給模型的線：每個單位帶它的編號和它回應的單位 */
export function issueInput(tracks: string[][], units: TextUnit[], nameOf: (speaker: string) => string, parentsOf: (id: string) => string[]): string {
  const byId = new Map(units.map((u) => [u.id, u]));
  return tracks
    .map((t) => {
      const inside = new Set(t);
      return ['# 線', ...t.map((id) => {
        const ps = parentsOf(id);
        return `${id} ${nameOf(byId.get(id)!.speaker)}｜${cut(byId.get(id)!.text)}${ps.length ? `（→ ${ps.map((x) => (inside.has(x) ? x : `${x}，在別條線`)).join('、')}）` : ''}`;
      })].join('\n');
    })
    .join('\n\n');
}

// 標題太長就切掉；切在括號裡面時，連那個沒關的括號一起拿掉（不然標題停在「（超思購蛋、疫苗、」）
export function cutTitle(raw: string): string {
  const all = [...raw.replace(/\s+/g, ' ').trim()];
  const cut = all.slice(0, POINT_TITLE_MAX).join('');
  const open = cut.lastIndexOf('（');
  return all.length > POINT_TITLE_MAX && open > 0 && !cut.slice(open).includes('）') ? cut.slice(0, open).trim() : cut;
}

// 檢查：每個討論點有標題和認得的單位；每個給的單位至少在一個討論點
export function validateIssues(raw: unknown, sent: ReadonlySet<string>): { points: { title: string; units: string[] }[]; missing: string[]; errors: string[] } {
  const got = (raw as { points?: unknown })?.points;
  if (!Array.isArray(got)) return { points: [], missing: [...sent], errors: ['沒有 points 陣列'] };
  const errors: string[] = [];
  const seen = new Set<string>();
  const points: { title: string; units: string[] }[] = [];
  got.forEach((p, k) => {
    const title = typeof p?.title === 'string' ? cutTitle(p.title) : '';
    const ids: string[] = Array.isArray(p?.units) ? [...new Set<string>(p.units.filter((x: unknown): x is string => typeof x === 'string'))] : [];
    const bad = ids.filter((x) => !sent.has(x));
    if (bad.length) errors.push(`第 ${k + 1} 個討論點有不認得的單位：${bad.slice(0, 8).join('、')}`);
    const units = ids.filter((x) => sent.has(x));
    if (!title) errors.push(`第 ${k + 1} 個討論點沒有標題`);
    if (!units.length) return;
    for (const u of units) seen.add(u);
    points.push({ title, units });
  });
  const missing = [...sent].filter((x) => !seen.has(x));
  if (missing.length) errors.push(`這些單位不在任何討論點裡：${missing.join('、')}`);
  return { points, missing, errors };
}

// 一個請求（不通過重問一次）。還是沒有放進討論點的單位：放進它回應的單位（或回應它的單位）所在的討論點；都沒有的，同一條線剩下的單位自己是一個討論點。
// 只有一個單位的線（沒有人回答的問題）也一起問：它談的事別的討論點也在談，就放進那個討論點。
// 單位全部都在另一個討論點裡的討論點不留（它沒有多說什麼）
export async function issuePoints(tracks: string[][], units: TextUnit[], nameOf: (speaker: string) => string, parentsOf: (id: string) => string[], { signal, chatFn = deps.chatFn, model = exchangeModel(), retries = 1 }: { signal?: AbortSignal; chatFn?: ChatFn; model?: string; retries?: number } = {}): Promise<PointsResult> {
  const order = new Map(units.map((u, i) => [u.id, i]));
  const text = new Map(units.map((u) => [u.id, u.text]));
  const asked = tracks;
  let got: { title: string; units: string[] }[] = [];
  let errors: string[] = [];
  let cost = 0;
  let requests = 0;
  if (asked.length) {
    const sent = new Set(asked.flat());
    const base: Parameters<ChatFn>[0] = [
      { role: 'system', content: ISSUE_SYSTEM },
      { role: 'user', content: `這場辯論的線：\n\n${issueInput(asked, units, nameOf, parentsOf)}` },
    ];
    let messages = base;
    let best: ReturnType<typeof validateIssues> | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal?.aborted) throw new SpeakerError('已取消');
      const { content, usage } = await chatFn(messages, { signal, model, ...ISSUE_REQUEST });
      requests++;
      cost += usage?.cost ?? 0;
      try {
        const now = validateIssues(parseJsonLoose(content), sent);
        if (!best || now.missing.length <= best.missing.length) best = now;
        errors = now.errors;
      } catch (e) {
        errors = [`不是 JSON：${(e as Error).message}`];
      }
      if (!errors.length) break;
      messages = [...base, { role: 'assistant', content }, { role: 'user', content: `這個回答有問題，請修正後重新輸出完整的 JSON：\n${errors.slice(0, 40).join('\n')}` }];
    }
    if (!best || !best.points.length) throw new SpeakerError(`整理討論點時，模型的輸出無法使用：${errors[0] ?? ''}`);
    got = best.points.map((p) => ({ title: p.title, units: [...p.units] }));
    errors = best.errors;
    // 沒放進去的單位
    const where = (id: string) => got.filter((p) => p.units.includes(id));
    const left: string[] = [];
    for (const id of best.missing.sort((a, b) => order.get(a)! - order.get(b)!)) {
      const near = [...parentsOf(id), ...units.filter((u) => parentsOf(u.id).includes(id)).map((u) => u.id)].flatMap(where);
      if (near.length) near[0].units.push(id);
      else left.push(id);
    }
    for (const t of asked) {
      const rest = t.filter((id) => left.includes(id));
      if (rest.length) got.push({ title: '', units: rest });
    }
  }
  for (const p of got) p.units = withContext(p.units, parentsOf);
  got = got.filter((p, i) => !got.some((q, j) => j !== i && p.units.every((u) => q.units.includes(u)) && (q.units.length > p.units.length || j < i)));
  const all = got.map((p) => ({ ...p, units: [...new Set(p.units)].sort((a, b) => order.get(a)! - order.get(b)!) })).sort((a, b) => order.get(a.units[0])! - order.get(b.units[0])!);
  return { points: all.map((p, i) => ({ id: `p${i + 1}`, title: p.title || preview(text.get(p.units[0]) ?? '', 15), units: p.units })), errors, requests, cost };
}

// 一個討論點裡的單位回應的話都不在這個討論點裡（往上一路也都不在）：把它直接回應的那些單位也放進來。
// 讀者才看得到這段話是在回什麼；不然它在圖上是一個沒有來由的方塊
export function withContext(units: string[], parentsOf: (id: string) => string[]): string[] {
  const inside = new Set(units);
  const reaches = (id: string): boolean => {
    const seen = new Set<string>();
    let level = parentsOf(id);
    while (level.length) {
      if (level.some((x) => inside.has(x))) return true;
      for (const x of level) seen.add(x);
      level = [...new Set(level.flatMap(parentsOf))].filter((x) => !seen.has(x));
    }
    return false;
  };
  const add = units.filter((u) => parentsOf(u).length && !reaches(u)).flatMap(parentsOf);
  return [...new Set([...units, ...add])];
}
