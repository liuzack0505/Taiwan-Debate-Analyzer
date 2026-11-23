// 模擬模式：沒有 TYPESAFE_API_KEY 時使用的關鍵字分類器。
// 只用來測試介面流程，結果不具分析價值。
import type { Candidate, Label, Sentence, UnitLink } from '../shared/types.ts';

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
  };
}

function bigrams(s: string): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

// ---- 交鋒 ----

// 模擬的連線（沒有 OpenRouter 金鑰或模擬模式）：只看輪次的順序和模擬的分類，讓介面試得起來。
// 有問號的單位開啟一個交鋒（要對方回答）；下一位開口的候選人（不是提問的人）那一輪裡其他的單位，回應前面最近一輪的問題。
// 主持人串場的話（沒有問號）不會結束等待回答的問題，所以媒體問一題、兩位候選人輪流回答都連得到。
// 另外（範例資料只有申論，這樣才看得到交鋒）：分類是攻擊、對象是一位候選人的單位開啟一個交鋒（攻擊）；
// 那位候選人之後分類是防禦的單位，回應前面最近一句攻擊他的話
export function mockLinks(units: Pick<Sentence, 'id' | 'speaker' | 'text'>[], labelOf: (id: string) => Pick<Label, 'function' | 'target'> | undefined = () => undefined): [string, UnitLink][] {
  const out: [string, UnitLink][] = [];
  const isQ = (t: string) => /[？?]/.test(t);
  const isCand = (id: string) => /^c\d+$/.test(id);
  const attackOn = new Map<string, string>(); // 候選人 → 最近一句攻擊他的單位
  let pending: { speaker: string; ids: string[] } | null = null;
  let turn: typeof units = [];
  const flush = () => {
    if (!turn.length) return;
    const speaker = turn[0].speaker;
    const opens = turn.filter((u) => isQ(u.text)).map((u) => u.id);
    const answers = pending && pending.speaker !== speaker && isCand(speaker) ? pending.ids : null;
    for (const u of turn) {
      const l = labelOf(u.id);
      let role: UnitLink = {};
      const to = (ids: string[]) => ({ replies: ids.map((unit) => ({ unit, spans: [] })) });
      if (opens.includes(u.id)) role = { asks: true };
      else if (answers) role = to(answers);
      else if (l?.function === 'attack' && isCand(l.target) && l.target !== speaker) attackOn.set(l.target, u.id);
      else if (l?.function === 'defense' && attackOn.has(speaker)) role = to([attackOn.get(speaker)!]);
      out.push([u.id, role]);
    }
    if (opens.length) pending = { speaker, ids: opens };
    turn = [];
  };
  for (const u of units) {
    if (u.speaker === 'trimmed') {
      flush();
      continue;
    }
    if (turn.length && turn[0].speaker !== u.speaker) flush();
    turn.push(u);
  }
  flush();
  return out;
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

/** 一個反應：開啟的單位（question）、被反應的那一位在這個交鋒裡的回應（reply）、反應的單位（text） */
export interface ReactionItem {
  id: string;
  speakerId: string;
  question: string;
  reply: string;
  text: string;
}
export interface ReactionResult {
  id: string;
  kind: string;
  confidence: number;
}
export function mockReaction(item: ReactionItem): ReactionResult {
  const t = item.text;
  const kind = /謝謝|同意|沒錯/.test(t) ? 'accepts' : /[？?]/.test(t) ? 're_asks' : 'challenges';
  return { id: item.id, kind, confidence: 0.6 };
}

