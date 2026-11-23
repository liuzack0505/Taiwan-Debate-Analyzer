// 回應的連線（分析裡分類之後的階段）：每一輪發言（每一位說話者，主持人和媒體也算）送一次請求給語言模型（OpenRouter，預設 Claude Haiku 5.5），
// 整場逐字稿放在可以快取的前段，請模型對這一輪的每個單位回答三件事：它對著先前別人說的哪些話說（replies）、
// 有沒有要對方回答（asks）、是不是在為自己這一輪後面的一個單位鋪陳（setup）。
// 模型用 cue（逐字稿的小段）的編號指一段話；這裡檢查之後換成單位的編號，和被回應的那一句在單位文字裡的位置
// （cue 所在的句子：往前、往後到強標點）。這個檔案以外都只看單位。
// 回答要通過檢查（這一輪的每個單位剛好一次、依序；asks 是 true 或 false；replies 指到這個單位之前、別人說的話；
// setup 指到自己這一輪後面的單位），不通過就把原因告訴模型重問一次，還是不通過的欄位不用。
// 提示詞只講原則，不放任何一場辯論的例子：它要能用在任何形式的辯論。好不好由使用者看圖決定
import './env.ts';
import { sectionAt, type Section, type SectionKind } from '../shared/exchanges.ts';
import type { ReplyLink, Sentence, UnitLink } from '../shared/types.ts';
import { isMock } from './jev.ts';
import { chatFull, hasKey, parseJsonLoose, SpeakerError, type ChatInput, type ChatResult } from './speakers.ts';
import { settingNum, settingText } from './settings.ts';

/** 找回應連線的模型（設定頁的「找交鋒」）；分析開始時讀一次。討論線的標題也用這個模型 */
export const exchangeModel = (): string => settingText('EXCHANGE_MODEL');
/** 同時送幾輪（設定頁的「同時找交鋒的輪數」） */
export const exchangeConcurrency = (): number => settingNum('EXCHANGE_CONCURRENCY');
/** 模擬模式或沒有 OpenRouter 金鑰：用 mockLinks（只看輪次的順序），不送請求 */
export const canExchange = (): boolean => !isMock() && hasKey();

export type ChatFn = (messages: ChatInput[], opts: { signal?: AbortSignal; model?: string; temperature?: number | null; extra?: Record<string, unknown> }) => Promise<ChatResult>;
// 測試可以換掉真的模型呼叫
export const deps: { chatFn: ChatFn } = { chatFn: chatFull };
/** 和量測一樣：不送 temperature，輸出最多 12000 token，要 OpenRouter 回報花費 */
export const EXCHANGE_REQUEST = { temperature: null, extra: { max_tokens: 12000, usage: { include: true } } } as const;

export const EXCHANGE_SYSTEM = `你是辯論分析師。你的工作是讓沒有看這場辯論的人看得出來：每一段話是對著哪一段話說的。

使用者會先給整場辯論的逐字稿。逐字稿是一輪一輪的發言（開頭一行是【說話者】），每一輪下面每個單位一行。
文字裡每一小段前面有它的編號，例如「⟨1012⟩…⟨1013⟩…」。之後都用小段的編號指一段話。
接著會指定一輪發言。請對這一輪的每個單位回答三件事：

1. "replies"：這個單位是對著先前別人說的哪些話說的。
   「對著某段話說」是指：沒有那段話，就不會有這個單位。回答它、被問了卻改講別的、反駁、質疑、追問、接受，都算。
   填那段話所在的小段的編號，愈準愈好：對方的一個單位裡有好幾個問題或好幾項指控時，指到這個單位真正在談的那一個或那幾個。
   輪到他回答，但他說的話沒有對著任何一個問題時，把要他回答的每一個問題都列出來。
   只是談到同一個議題不算。隔了很遠的話，只有他明白指回去（引用、「你剛剛說」、直接反駁）才算。
   不是對著誰說的（自己的主張、政見、程序的話、客套話）：空陣列。
   只是主持程序的話（把發言權交給下一位、報時間、宣布規則、道謝）不是在回應誰，也不是在問誰：replies 是空陣列，asks 是 false。

2. "asks"：這個單位有沒有要在場的另一方回答一件事。
   對方可以針對它給一個答案（事實、原因、做法、立場）就是 true，語氣帶著批評也一樣。
   只是用問句來指控，沒有要等對方回答，是 false。

3. "setup"：這個單位只是在為自己這一輪後面的一個問題或指控鋪陳時，填那個單位裡任何一小段的編號；否則填 null。

單位不要切開，也不要合併。輸出的單位要和給的一模一樣（from 是給的單位開頭，to 是下一個單位開頭的前一段），依序、一個都不少。

只輸出一個 JSON 物件，不要其他文字：
{"units":[{"from":1012,"to":1020,"replies":[],"asks":false,"setup":1021},{"from":1021,"to":1032,"replies":[],"asks":true,"setup":null},{"from":1043,"to":1047,"replies":[1024,1029],"asks":false,"setup":null}]}`;

export type ExchangeUnit = Pick<Sentence, 'id' | 'speaker' | 'text' | 'cue'>;

const isCandidate = (id: string) => /^c\d+$/.test(id);
const SECTION_NAME: Record<SectionKind, string> = { statement: '申論或結論', cross: '交叉詰問', question: '媒體提問' };

/** 說話者的名字（和量測一樣）：主持人、媒體提問人（other）、候選人的名字 */
export const roleName = (candidates: { id: string; name?: string; label?: string }[]) => (speaker: string): string => {
  if (speaker === 'mod') return '主持人';
  if (speaker === 'other') return '媒體提問人';
  const c = candidates.find((x) => x.id === speaker);
  return c?.name || c?.label || speaker;
};

/** 一輪裡的一個單位：編號，和它的 cue 範圍（from、to 都包含） */
export interface TurnUnit {
  id: string;
  from: number;
  to: number;
}
/** 一輪發言：同一位說話者連續的單位；略過的內容不算，也會把前後分成兩輪 */
export interface ExchangeTurn {
  speaker: string;
  units: TurnUnit[];
}
/** 整場的輪次，和檢查要用的東西 */
export interface ExchangeIndex {
  turns: ExchangeTurn[];
  /** cue → 它所在的單位（略過的內容沒有） */
  unitAt: Map<number, string>;
  speakerOf: Map<string, string>;
  cues: number;
  /** cue → 它所在的句子在單位文字裡的位置（往前、往後到強標點）；找不到位置的 cue 沒有 */
  spanAt: Map<number, [number, number]>;
}

const STRONG_END = /[。？！!?]["”’」』）)]*$/;

// 一個單位裡每個 cue 所在的句子：cue 的文字依序在單位的文字裡找位置，再往前、往後延伸到強標點
function sentenceSpans(text: string, from: number, to: number, cueText: (cue: number) => string, out: Map<number, [number, number]>) {
  const parts: { cue: number; a: number; b: number; end: boolean }[] = [];
  let cursor = 0;
  for (let c = from; c <= to; c++) {
    const t = cueText(c).trim();
    if (!t) continue;
    const a = text.indexOf(t, cursor);
    if (a < 0) continue;
    parts.push({ cue: c, a, b: a + t.length, end: STRONG_END.test(t) });
    cursor = a + t.length;
  }
  parts.forEach((p, k) => {
    let i = k;
    while (i > 0 && !parts[i - 1].end) i--;
    let j = k;
    while (j < parts.length - 1 && !parts[j].end) j++;
    out.set(p.cue, [parts[i].a, parts[j].b]);
  });
}

// units：全部的單位（依時間，略過的內容也在裡面，才算得出每個單位的 cue 範圍）；cues：逐字稿有幾個 cue；
// cueText：每個 cue 的文字（有給才算得出被回應的句子的位置）
export function exchangeIndex(units: ExchangeUnit[], cues: number, cueText?: (cue: number) => string): ExchangeIndex {
  const turns: ExchangeTurn[] = [];
  const unitAt = new Map<number, string>();
  const speakerOf = new Map<string, string>();
  const spanAt = new Map<number, [number, number]>();
  let open: ExchangeTurn | null = null;
  units.forEach((u, k) => {
    if (u.speaker === 'trimmed') {
      open = null;
      return;
    }
    const to = (units[k + 1]?.cue ?? cues) - 1;
    for (let c = u.cue; c <= to; c++) unitAt.set(c, u.id);
    if (cueText) sentenceSpans(u.text, u.cue, to, cueText, spanAt);
    speakerOf.set(u.id, u.speaker);
    if (!open || open.speaker !== u.speaker) turns.push((open = { speaker: u.speaker, units: [] }));
    open.units.push({ id: u.id, from: u.cue, to });
  });
  return { turns, unitAt, speakerOf, cues, spanAt };
}

// 整場逐字稿：一輪一段，開頭一行【說話者】，每個單位一行，每個 cue 前面有它的編號
export function exchangeTranscript(index: ExchangeIndex, cueText: (cue: number) => string, nameOf: (speaker: string) => string): string {
  return index.turns
    .map((t) => {
      const lines = t.units.map((u) => {
        let line = '';
        for (let c = u.from; c <= u.to; c++) line += `⟨${c}⟩${cueText(c).trim()}`;
        return line;
      });
      return `【${nameOf(t.speaker)}】\n${lines.join('\n')}`;
    })
    .join('\n\n');
}

// 一輪的請求：系統提示、使用者訊息分兩段：整場逐字稿（標 cache_control，之後的請求從快取讀）和這一輪的指定
export function buildExchangeMessages(transcript: string, turn: ExchangeTurn, name: string): ChatInput[] {
  return [
    { role: 'system', content: EXCHANGE_SYSTEM },
    {
      role: 'user',
      content: [
        { type: 'text', text: `整場辯論的逐字稿：\n\n${transcript}`, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `請標註這一輪：【${name}】的發言，小段 ${turn.units[0].from} 到 ${turn.units.at(-1)!.to}；給的單位開頭是 ${turn.units.map((u) => u.from).join('、')}。` },
      ],
    },
  ];
}

/** 檢查的結果：每個單位的連線（沒通過的欄位已經拿掉；links 是 null 表示結構不對，整份不能用）和所有的問題 */
export interface TurnCheck {
  links: [string, UnitLink][] | null;
  errors: string[];
  /** 欄位的形狀不對的單位（重問之後還在裡面的，不對的欄位不用） */
  bad: Set<string>;
}

// 檢查模型對一輪的回答，把 cue 換成單位和句子的位置
export function validateTurn(raw: unknown, turn: ExchangeTurn, index: ExchangeIndex): TurnCheck {
  const list = (raw as { units?: unknown })?.units;
  if (!Array.isArray(list) || !list.length) return { links: null, errors: ['沒有 units 陣列'], bad: new Set() };
  const errors: string[] = [];
  const bad = new Set<string>();
  // 結構：照給的單位，依序、一個都不少、不切開也不合併
  for (let n = 0; n < Math.max(list.length, turn.units.length); n++) {
    const want = turn.units[n];
    const got = list[n] as { from?: unknown; to?: unknown } | undefined;
    if (!want) errors.push(`多了單位 ${JSON.stringify([got?.from, got?.to])}：這一輪只有 ${turn.units.length} 個單位`);
    else if (!got) errors.push(`少了單位 ${want.from}–${want.to}`);
    else if (Number(got.from) !== want.from || Number(got.to) !== want.to) errors.push(`第 ${n + 1} 個單位要是 ${want.from}–${want.to}（不能切開也不能合併），收到 ${JSON.stringify([got.from, got.to])}`);
  }
  if (errors.length) return { links: null, errors, bad };
  const rows = list as { asks?: unknown; replies?: unknown; setup?: unknown }[];
  const links: [string, UnitLink][] = turn.units.map((u, n) => {
    const name = `${u.from}–${u.to}`;
    const row = rows[n];
    const link: UnitLink = {};
    if (typeof row.asks !== 'boolean') (errors.push(`${name} 要有 asks（true 或 false）`), bad.add(u.id));
    else if (row.asks) link.asks = true;
    if (!Array.isArray(row.replies)) (errors.push(`${name} 要有 replies（小段編號的陣列，沒有就是 []）`), bad.add(u.id));
    else {
      const arr = (row.replies as unknown[]).map(Number);
      const good = arr.filter((c) => Number.isInteger(c) && c >= 0 && c < u.from && index.unitAt.has(c) && index.speakerOf.get(index.unitAt.get(c)!) !== turn.speaker);
      // 有對的也有不對的：對的留著，不對的告訴模型（重問之後還是這樣，就只用對的）
      if (good.length < arr.length) errors.push(`${name} 的 replies 只能是這個單位之前、別人說的話的編號；不對的編號：${arr.filter((c) => !good.includes(c)).join('、')}`);
      const by = new Map<string, ReplyLink>();
      for (const c of good) {
        const unit = index.unitAt.get(c)!;
        const r = by.get(unit) ?? { unit, spans: [] };
        const span = index.spanAt.get(c);
        if (span && !r.spans.some((x) => x[0] === span[0] && x[1] === span[1])) r.spans.push(span);
        by.set(unit, r);
      }
      for (const r of by.values()) r.spans.sort((a, b) => a[0] - b[0]);
      if (by.size) link.replies = [...by.values()];
    }
    if (row.setup !== null && row.setup !== undefined) {
      const of = Number(row.setup);
      const own = turn.units.findIndex((x) => of >= x.from && of <= x.to);
      if (own <= n) errors.push(`${name} 的 setup（${String(row.setup)}）要指自己這一輪裡後面的單位，或是 null`);
      else link.setup = turn.units[own].id;
    }
    return [u.id, link];
  });
  return { links, errors, bad };
}

/** 一輪的結果：每個單位的連線、重問之後還是不通過的原因（空的是通過）、花費 */
export interface TurnLinks {
  links: [string, UnitLink][];
  errors: string[];
  /** 重問之後欄位的形狀還是不對的單位（結構不對就是整輪）：它們的連線不完整 */
  bad: string[];
  requests: number;
  /** OpenRouter 回報的花費（美元） */
  cost: number;
}

// 一輪：最多兩個請求。第二個請求帶上模型的回答和問題；還是不通過就用最後一份結構對的回答（不通過的欄位不用），
// 兩份的結構都不對就整輪都沒有連線。網路、金鑰、取消（SpeakerError）直接丟出去：分析失敗，接續時再做這一輪
export async function exchangeTurn(turn: ExchangeTurn, transcript: string, index: ExchangeIndex, name: string, { signal, chatFn = deps.chatFn, model = exchangeModel(), retries = 1 }: { signal?: AbortSignal; chatFn?: ChatFn; model?: string; retries?: number } = {}): Promise<TurnLinks> {
  const base = buildExchangeMessages(transcript, turn, name);
  let messages = base;
  let best: [string, UnitLink][] | null = null;
  let bad = turn.units.map((u) => u.id);
  let errors: string[] = ['沒有回答'];
  let cost = 0;
  let requests = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new SpeakerError('已取消');
    const { content, usage } = await chatFn(messages, { signal, model, ...EXCHANGE_REQUEST });
    requests++;
    cost += usage?.cost ?? 0;
    try {
      const check = validateTurn(parseJsonLoose(content), turn, index);
      errors = check.errors;
      if (check.links) {
        best = check.links;
        bad = [...check.bad];
      }
    } catch (e) {
      errors = [`不是 JSON：${(e as Error).message}`];
    }
    if (!errors.length) break;
    messages = [...base, { role: 'assistant', content }, { role: 'user', content: `這個回答有問題，請修正後重新輸出完整的 JSON：\n${errors.slice(0, 30).join('\n')}` }];
  }
  return { links: best ?? turn.units.map((u) => [u.id, {}]), errors, bad, requests, cost };
}

// 給複查模型的整場逐字稿：換段落種類的地方一行「## 段落：…」，每一輪前面空一行，每個單位一行「編號|說話者|文字」
export function unitTranscript(units: ExchangeUnit[], sections: Section[] | null | undefined, nameOf: (speaker: string) => string): string {
  const out: string[] = [];
  let sec: SectionKind | null = null;
  let prev: string | null = null;
  for (const u of units) {
    if (u.speaker === 'trimmed') continue;
    const k = sectionAt(sections, u.cue);
    if (k !== sec) out.push('', `## 段落：${SECTION_NAME[k]}`), (sec = k), (prev = null);
    if (u.speaker !== prev) out.push(''), (prev = u.speaker);
    out.push(`${u.id}|${nameOf(u.speaker)}|${u.text.replace(/\n/g, ' ')}`);
  }
  return out.join('\n').trim();
}

export { isCandidate };
