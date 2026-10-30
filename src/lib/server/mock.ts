// 模擬模式：沒有 TYPESAFE_API_KEY 時使用的關鍵字分類器。
// 只用來測試介面流程，結果不具分析價值。
import type { Candidate, Label } from '../shared/types.ts';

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
    hasEvidence: /\d|億|萬|百分之|年/.test(t) ? 0.8 : 0.15,
    isPromise: /我會|我將|承諾|當選後|上任後/.test(t) ? 0.85 : 0.1,
  };
}

function bigrams(s: string): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

export interface LinkOption {
  id: string;
  speakerLabel?: string;
  text: string;
}
export interface DefenseItem {
  id: string;
  speakerId?: string;
  text: string;
  options: LinkOption[];
}
export interface LinkResult {
  id: string;
  attackId: string | null;
  confidence: number;
}

export function mockLink(defense: DefenseItem): LinkResult {
  if (!defense.options.length) return { id: defense.id, attackId: null, confidence: 0 };
  const mine = bigrams(defense.text);
  let best: LinkOption | null = null;
  let bestScore = 0;
  for (const o of defense.options) {
    let n = 0;
    for (const b of bigrams(o.text)) if (mine.has(b)) n++;
    if (n > bestScore) {
      bestScore = n;
      best = o;
    }
  }
  return best && bestScore >= 2
    ? { id: defense.id, attackId: best.id, confidence: Math.min(0.95, 0.4 + bestScore * 0.08) }
    : { id: defense.id, attackId: null, confidence: 0.2 };
}
