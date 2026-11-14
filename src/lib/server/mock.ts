// 模擬模式：沒有 TYPESAFE_API_KEY 時使用的關鍵字分類器。
// 只用來測試介面流程，結果不具分析價值。
import { buildChains, type DebateTurn, type ExchangeView } from '../shared/exchanges.ts';
import { preview } from '../shared/explore.ts';
import type { Candidate, Label, Point, Sentence } from '../shared/types.ts';

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return (h >>> 0) / 4294967295;
}

const RULES = {
  defense: /抹黑|不實|造謠|澄清|事實上|指控|扭曲|不是事實|誤解|主要是因為|實際負擔|說我|至於|估算過/,
  attack: /失敗|浪費|跳票|空頭|騙|貪|弊|無能|只會|沒有做|做不到|延宕|落後|不負責|拖延|倒數|超支|卻沒有|沒有說|說成|從來沒有/,
  acclaim: /我會|我將|我要|承諾|推動|爭取|完成|任內|政績|打造|規劃|我們會|我當選|提出/,
  other: /大家好|謝謝|感謝|各位|鄉親|晚安|早安|午安/,
};

export function mockClassify(item: { id: string; text: string; speakerId: string }, candidates: Pick<Candidate, 'id' | 'number' | 'name'>[]): Label {
  const t = item.text;
  let fn = 'other';
  for (const k of ['defense', 'attack', 'acclaim', 'other'] as const) {
    if (RULES[k].test(t)) {
      fn = k;
      break;
    }
  }
  if (fn === 'other' && !RULES.other.test(t) && t.length > 18) fn = 'acclaim';

  const others = candidates.filter((c) => c.id !== item.speakerId);
  let target = 'none';
  if (fn === 'attack' || fn === 'defense') {
    const hit = others.find((c) => (c.number && t.includes(`${c.number}號`)) || (c.name && t.includes(c.name.slice(0, 1))));
    target = hit ? hit.id : 'other_actor';
  }
  const r = hash(t);
  return {
    id: item.id,
    function: fn,
    functionConfidence: 0.35 + r * 0.6,
    functionProbs: {},
    topic: fn === 'other' ? 'none' : /誠信|人格|能力|經驗|操守|說謊/.test(t) ? 'character' : 'policy',
    topicConfidence: 0.7,
    target,
    targetConfidence: 0.7,
    defenseType: fn === 'defense' ? (/造謠|不實|根本沒有|不是事實/.test(t) ? 'denial' : 'minimize') : 'not_defense',
    defenseConfidence: 0.6,
    speechAct: /[？?]|請問|是不是|為什麼|怎麼/.test(t) ? 'question' : RULES.other.test(t) && t.length < 20 ? 'other' : 'assertion',
    speechActConfidence: 0.7,
  };
}

function bigrams(s: string): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

// ---- 提問與交叉詰問（第 4 版） ----

/** 模擬：主持人和媒體的單位有問號、「請問」或「請…說明／告訴」是提問；串場話是程序；其他是背景 */
export function mockHostAct(text: string): { act: string; confidence: number } {
  if (/[？?]|請問|請.{0,12}(說明|告訴|分享|談談|回答)/.test(text)) return { act: 'question', confidence: 0.6 };
  if (/歡迎|謝謝|感謝|大家好|晚安|請.{0,12}(發言|開始|上台|結論|申論)|時間|規則|休息|接下來|進行/.test(text)) return { act: 'procedural', confidence: 0.6 };
  return { act: 'context', confidence: 0.5 };
}

// 模擬的回應連結（沒有 OpenRouter 金鑰或模擬模式）：只看輪次的結構，結果都符合 validateLinks 的規則。
// 交叉詰問：回答的人的單位 → 這個回合提問輪次裡在它之前的第一個問題；提問的人第二次發言（第 3 輪）→ 剛才那輪回答的第一個單位；
// 媒體提問：候選人的單位 → 開始這個回合的問題；回合以外（申論）的防禦 → 前面最近一句攻擊這位候選人的話（範例資料只有申論，才看得到回應鏈）；
// 其他都沒有上層
export function mockLinks(view: ExchangeView, labelOf: (id: string) => Pick<Label, 'function' | 'target'> | undefined = () => undefined): [string, string | null][] {
  const out: [string, string | null][] = [];
  const pos = new Map(view.units.map((u) => [u.id, u.idx]));
  const lastAttackOn = (id: string, speaker: string) => {
    for (let i = pos.get(id)! - 1; i >= 0; i--) {
      const u = view.units[i];
      const l = labelOf(u.id);
      if (u.speaker !== speaker && l?.function === 'attack' && l.target === speaker) return u.id;
    }
    return null;
  };
  const rounds = new Map<number, DebateTurn[]>();
  for (const t of view.turns) if (t.round !== null) rounds.set(t.round, [...(rounds.get(t.round) ?? []), t]);
  for (const t of view.turns) {
    if (!/^c\d+$/.test(t.speaker)) continue;
    const before = t.round === null ? [] : rounds.get(t.round)!.slice(0, rounds.get(t.round)!.indexOf(t));
    let parent: string | null = null;
    if (t.section === 'cross' && t.round !== null) {
      if (!t.asking) parent = before.filter((x) => x.asking).flatMap((x) => x.ids).find(view.isQ) ?? null;
      else if (t.pos === 2) parent = before.find((x) => x.pos === 1)?.ids[0] ?? null;
    } else if (t.section === 'question' && t.round !== null) {
      parent = before.filter((x) => !/^c\d+$/.test(x.speaker)).flatMap((x) => x.ids).find(view.isQ) ?? null;
    }
    for (const id of t.ids) out.push([id, t.round === null && labelOf(id)?.function === 'defense' ? lastAttackOn(id, t.speaker) : parent]);
  }
  return out;
}

// 模擬的討論點（沒有 OpenRouter 金鑰或模擬模式）：回應連結連在一起的單位是一個討論點，標題是第一個單位開頭的字
export function mockPoints(units: Pick<Sentence, 'id' | 'idx' | 'text'>[], parentOf: (id: string) => string | null | undefined): Point[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  return buildChains(units, parentOf).chains.map((c, i) => ({ id: `p${i + 1}`, title: preview(byId.get(c.ids[0])!.text, 15), units: c.ids }));
}

export interface AnswerItem {
  key: string;
  speakerId: string;
  question: string;
  reply: string;
}
export interface AnswerResult {
  key: string;
  answered: string;
  nonReply: string | null;
  confidence: number;
  /** 沒有回答時，「哪一種不回答」的信心 */
  nonReplyConfidence?: number;
}
// 模擬：問題和回答的字重疊越多，越算有回答（重疊一些算隱含回答）；沒有回答一律算「轉而談自己的政治論點」
export function mockAnswer(item: AnswerItem): AnswerResult {
  const q = bigrams(item.question);
  let n = 0;
  for (const b of bigrams(item.reply)) if (q.has(b)) n++;
  const answered = n >= 6 ? 'reply' : n >= 2 ? 'implicit' : 'none';
  return { key: item.key, answered, nonReply: answered === 'none' ? 'political_point' : null, confidence: 0.6 };
}

export interface FollowUpItem {
  id: string;
  speakerId: string;
  question: string;
  reply: string;
  text: string;
}
export interface FollowUpResult {
  id: string;
  kind: string;
  confidence: number;
}
export function mockFollowUp(item: FollowUpItem): FollowUpResult {
  const t = item.text;
  const kind = /不對|沒有回答|錯|不了解|不清楚/.test(t) ? 'challenges' : /[？?]/.test(t) ? 're_asks' : /謝謝|同意|沒錯/.test(t) ? 'accepts' : 'moves_on';
  return { id: item.id, kind, confidence: 0.6 };
}

