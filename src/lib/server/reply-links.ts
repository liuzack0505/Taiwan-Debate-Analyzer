// 回應連結（分析的第三階段）：每一輪候選人的發言送一次請求給語言模型（OpenRouter，預設 Claude Haiku 5.5），
// 整場逐字稿放在可以快取的前段，請模型列出這一輪每個單位回應前面哪些單位（上層）。
// 回答要通過檢查（這一輪的每個單位剛好一次；上層存在、在前面、是別人說的；主持人和媒體的單位只有提問可以當上層；客套話沒有上層），
// 不通過就把原因告訴模型重問一次，還是不通過就留下通過檢查的部分。每個單位只留第一個上層。
// 2026-11-08 在 TVBS 那場量過：precision 0.95、recall 1.00（只留第一個：0.93 / 0.98），一場約 US$0.06（experiment.md 第 8 節）。
// 提示詞、逐字稿的格式和檢查都和量測一樣（scripts/measure-links.ts 用這一支量）。
import './env.ts';
import { sectionAt, type Section, type SectionKind } from '../shared/exchanges.ts';
import type { Sentence } from '../shared/types.ts';
import { isMock } from './jev.ts';
import { chatFull, hasKey, parseJsonLoose, SpeakerError, type ChatInput, type ChatResult } from './speakers.ts';
import { DEFAULT_TEXT_MODEL, settingNum, settingText } from './settings.ts';

export const DEFAULT_LINK_MODEL = DEFAULT_TEXT_MODEL;
/** 找回應連結的模型（設定頁的「找回應連結」）；分析開始時讀一次 */
export const linkModel = (): string => settingText('LINK_MODEL');
/** 同時送幾輪（設定頁的「同時找回應的輪數」） */
export const linkConcurrency = (): number => settingNum('LINK_CONCURRENCY');
/** 模擬模式或沒有 OpenRouter 金鑰：用 mockLinks（只看輪次的結構），不送請求 */
export const canLink = (): boolean => !isMock() && hasKey();

export type LinkChatFn = (messages: ChatInput[], opts: { signal?: AbortSignal; model?: string; temperature?: number | null; extra?: Record<string, unknown> }) => Promise<ChatResult>;
// 測試可以換掉真的模型呼叫
export const deps: { chatFn: LinkChatFn } = { chatFn: chatFull };
/** 和量測一樣：不送 temperature，輸出最多 8000 token（推理佔大部分），要 OpenRouter 回報花費 */
export const LINK_REQUEST = { temperature: null, extra: { max_tokens: 8000, usage: { include: true } } } as const;

export const LINK_SYSTEM = `你要找出一場臺灣選舉辯論裡，候選人的每個單位在回應先前的哪些單位。
使用者會先給整場辯論的逐字稿，每行一個單位，格式是「編號|說話者|文字」。主持人和媒體提問人的單位，說話者後面標了（提問）、（背景）或（程序）。
接著會指定一輪候選人的發言。請對這一輪的每個單位，列出它回應的先前單位（上層）。

回應包括：
- 回答一個問題（主持人、媒體或對手問的）。一個回答分成好幾個單位時，每個單位都連到它回答的問題；回答裡改講自己政見、迴避問題的單位，也連到那個問題。
- 回應一句攻擊或批評：否認、解釋、反擊，或改講自己的政績都算。
- 提問的人回應對手對自己問題的回答（追問）：連到對手回答裡被回應的那個單位。
- 評論或反駁對手說過的數據、政見或政績：連到那句話。
只有在單位明白指回辯論裡說過的話（「剛剛」「你提到」、引用、直接反駁同一件事）時，才連到其他回合或申論裡的話。

規則：
- 上層只能是這個單位之前、別人說的單位。
- 主持人和媒體提問人的單位，只有標（提問）的可以當上層；標（程序）或（背景）的不行。
- 一個單位可以有好幾個上層，最直接的放第一個。不確定時寧可列出來，之後會逐一檢查。
- 只是打招呼、道謝、自我介紹，或照主持人的指示開始、結束的單位，標 "ritual": true，不列上層。
- 沒有回應任何先前的話（自己的陳述、新的攻擊、新的問題），上層是空的。

只輸出一個 JSON 物件，不要其他文字，例如：
{"units":[{"id":"s66","parents":["s61"]},{"id":"s72","ritual":true},{"id":"s77","parents":[]}]}
這一輪的每個單位都要出現一次，依序排列。`;

export type LinkUnit = Pick<Sentence, 'id' | 'speaker' | 'text' | 'cue'>;
/** 整場逐字稿和檢查要用的東西 */
export interface LinkContext {
  /** 依時間的單位；略過的內容（speaker 'trimmed'）不算 */
  units: LinkUnit[];
  sections: Section[] | null | undefined;
  /** 主持人和媒體單位的作用（question / procedural / context） */
  hostActOf: (id: string) => string | undefined;
  /** 說話者的名字：候選人的名字、主持人、媒體提問人 */
  nameOf: (speaker: string) => string;
}

const isCandidate = (id: string) => /^c\d+$/.test(id);
const SECTION_NAME: Record<SectionKind, string> = { statement: '申論或結論', cross: '交叉詰問', question: '媒體提問' };
const HOST_TAG: Record<string, string> = { question: '（提問）', context: '（背景）', procedural: '（程序）' };

/** 說話者的名字（和量測一樣）：主持人、媒體提問人（other）、候選人的名字 */
export const roleName = (candidates: { id: string; name?: string; label?: string }[]) => (speaker: string): string => {
  if (speaker === 'mod') return '主持人';
  if (speaker === 'other') return '媒體提問人';
  const c = candidates.find((x) => x.id === speaker);
  return c?.name || c?.label || speaker;
};

/** 輪次：同一位說話者連續的單位（略過的內容不算） */
export function speakerTurns(units: LinkUnit[]): LinkUnit[][] {
  const turns: LinkUnit[][] = [];
  for (const u of units) {
    if (u.speaker === 'trimmed') continue;
    const last = turns.at(-1);
    if (last && last[0].speaker === u.speaker) last.push(u);
    else turns.push([u]);
  }
  return turns;
}
/** 要送的輪次：一位候選人連續的單位 */
export const candidateTurns = (units: LinkUnit[]): LinkUnit[][] => speakerTurns(units).filter((t) => isCandidate(t[0].speaker));

// 整場逐字稿：換段落種類的地方一行「## 段落：…」，每一輪前面空一行，每個單位一行「編號|說話者（主持人和媒體加作用）|文字」
export function linkTranscript({ units, sections, hostActOf, nameOf }: LinkContext): string {
  const out: string[] = [];
  let sec: SectionKind | null = null;
  for (const t of speakerTurns(units)) {
    const k = sectionAt(sections, t[0].cue);
    if (k !== sec) out.push('', `## 段落：${SECTION_NAME[k]}`), (sec = k);
    out.push('');
    for (const u of t) out.push(`${u.id}|${nameOf(u.speaker)}${isCandidate(u.speaker) ? '' : (HOST_TAG[hostActOf(u.id) ?? 'procedural'] ?? HOST_TAG.procedural)}|${u.text.replace(/\n/g, ' ')}`);
  }
  return out.join('\n').trim();
}

// 一輪的請求：系統提示、使用者訊息分兩段：整場逐字稿（標 cache_control，之後的請求從快取讀）和這一輪的指定
export function buildLinkMessages(transcript: string, turn: LinkUnit[], name: string): ChatInput[] {
  return [
    { role: 'system', content: LINK_SYSTEM },
    {
      role: 'user',
      content: [
        { type: 'text', text: `整場辯論的逐字稿：\n\n${transcript}`, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `請標註這一輪：${name}的發言，單位 ${turn.map((u) => u.id).join('、')}。` },
      ],
    },
  ];
}

/** 檢查用的索引：位置、說話者、主持人和媒體單位的作用 */
export interface LinkIndex {
  pos: Map<string, number>;
  speakerOf: Map<string, string>;
  hostActOf: (id: string) => string | undefined;
}
export function linkIndex({ units, hostActOf }: Pick<LinkContext, 'units' | 'hostActOf'>): LinkIndex {
  const kept = units.filter((u) => u.speaker !== 'trimmed');
  return { pos: new Map(kept.map((u, i) => [u.id, i])), speakerOf: new Map(kept.map((u) => [u.id, u.speaker])), hostActOf };
}

/** 模型對一個單位的回答（通過檢查的上層，最直接的在第一個） */
export interface LinkProposal {
  id: string;
  parents: string[];
  ritual: boolean;
}

// 檢查模型的回答：回傳通過檢查的部分和所有的問題（不合規則的上層丟掉）
export function validateLinks(raw: unknown, turn: LinkUnit[], index: LinkIndex): { units: LinkProposal[]; errors: string[] } {
  const list = (raw as { units?: unknown })?.units;
  if (!Array.isArray(list)) return { units: [], errors: ['沒有 units 陣列'] };
  const errors: string[] = [];
  const want = new Set(turn.map((u) => u.id));
  const seen = new Map<string, LinkProposal>();
  for (const x of list as { id?: string; parents?: unknown; ritual?: unknown }[]) {
    if (!x?.id || !want.has(x.id)) {
      errors.push(`${x?.id} 不在這一輪`);
      continue;
    }
    if (seen.has(x.id)) {
      errors.push(`${x.id} 出現兩次`);
      continue;
    }
    const ritual = x.ritual === true;
    const parents: string[] = [];
    for (const p of Array.isArray(x.parents) ? x.parents : []) {
      const pid = String(p);
      const at = index.pos.get(pid);
      const who = index.speakerOf.get(pid);
      if (at === undefined || who === undefined) errors.push(`${x.id} 的上層 ${p} 不存在`);
      else if (at >= index.pos.get(x.id)!) errors.push(`${x.id} 的上層 ${p} 不在它之前`);
      else if (who === index.speakerOf.get(x.id)) errors.push(`${x.id} 的上層 ${p} 是同一個人說的`);
      else if (!isCandidate(who) && index.hostActOf(pid) !== 'question') errors.push(`${x.id} 的上層 ${p} 不是提問`);
      else parents.push(pid);
    }
    if (ritual && parents.length) errors.push(`${x.id} 標了 ritual 又有上層`);
    seen.set(x.id, { id: x.id, parents: ritual ? [] : parents, ritual });
  }
  for (const id of want) if (!seen.has(id)) errors.push(`少了 ${id}`);
  return { units: turn.filter((u) => seen.has(u.id)).map((u) => seen.get(u.id)!), errors };
}

/** 一輪的結果：每個單位的上層（第一個；客套話或沒有是 null）、模型的完整回答、沒解決的問題、花費 */
export interface TurnLinks {
  parents: [string, string | null][];
  proposals: LinkProposal[];
  /** 重問之後還是不通過的原因（空的是通過） */
  errors: string[];
  requests: number;
  /** OpenRouter 回報的花費（美元） */
  cost: number;
}

// 一輪：最多兩個請求。第二個請求帶上模型的回答和問題；還是不通過就用通過檢查的部分（沒出現的單位沒有上層）。
// 網路、金鑰、取消（SpeakerError）直接丟出去：分析失敗，接續時再做這一輪
export async function linkTurn(turn: LinkUnit[], transcript: string, index: LinkIndex, name: string, { signal, chatFn = deps.chatFn, model = linkModel(), retries = 1 }: { signal?: AbortSignal; chatFn?: LinkChatFn; model?: string; retries?: number } = {}): Promise<TurnLinks> {
  const base = buildLinkMessages(transcript, turn, name);
  let messages = base;
  let last: { units: LinkProposal[]; errors: string[] } = { units: [], errors: ['沒有回答'] };
  let cost = 0;
  let requests = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new SpeakerError('已取消');
    const { content, usage } = await chatFn(messages, { signal, model, ...LINK_REQUEST });
    requests++;
    cost += usage?.cost ?? 0;
    try {
      last = validateLinks(parseJsonLoose(content), turn, index);
    } catch (e) {
      last = { units: [], errors: [`不是 JSON：${(e as Error).message}`] };
    }
    if (!last.errors.length) break;
    messages = [...base, { role: 'assistant', content }, { role: 'user', content: `這個回答有問題，請修正後重新輸出完整的 JSON：\n${last.errors.join('\n')}` }];
  }
  const got = new Map(last.units.map((p) => [p.id, p]));
  return {
    parents: turn.map((u) => [u.id, got.get(u.id)?.parents[0] ?? null]),
    proposals: last.units,
    errors: last.errors,
    requests,
    cost,
  };
}
