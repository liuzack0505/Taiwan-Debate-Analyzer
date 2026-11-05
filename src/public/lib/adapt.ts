// 資料包（公開網站讀到的檔案）→ 共用元件要的資料：候選人、單位、類別（Map）、連結（Map）、名稱，
// 和第 2 版的交鋒（段落、回應哪一個單位、追問、問題的判斷、回應鏈）。第 1 版沒有交鋒，多出來的舊欄位（具體證據、承諾）不讀
import { labeled, whoOf, type Who } from '#lib/client/util.ts';
import { ANSWERED_LABELS, DEFENSE_LABELS, FOLLOW_UP_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, SECTION_LABELS, SPEECH_ACT_LABELS, TOPIC_LABELS } from '#lib/shared/labels.ts';
import { buildChains, type Chain, type Section } from '#lib/shared/exchanges.ts';
import type { JudgmentValue } from '#lib/shared/label-edits.ts';
import type { Bundle } from '#lib/shared/publish.ts';
import type { Candidate, Label, Sentence } from '#lib/shared/types.ts';

const NAMES: Record<string, Record<string, string>> = { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, speechAct: SPEECH_ACT_LABELS, answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, followUp: FOLLOW_UP_LABELS, section: SECTION_LABELS };

export interface View {
  candidates: Candidate[];
  cands: ReturnType<typeof labeled>;
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  sentences: Sentence[];
  labels: Map<string, Label>;
  links: Map<string, string>;
  eff: (id: string) => string | undefined;
  /** 有沒有交鋒（第 2 版、分析過提問與交叉詰問） */
  hasExchanges: boolean;
  sections: Section[] | null;
  parentOf: (id: string) => string | null;
  followUpOf: (id: string) => string | null;
  judgmentKeys: string[];
  judgmentOf: (key: string) => JudgmentValue | null;
  /** 單位 → 它所在的回應鏈；不在鏈裡的沒有 */
  chainOf: (id: string) => Chain | null;
}

export function toView(b: Bundle): View {
  const candidates: Candidate[] = b.candidates.map((c) => ({ id: c.id, number: c.number, name: c.name }));
  const sentences: Sentence[] = b.sentences.map((s, i) => ({ id: s.id, idx: i, speaker: s.speaker, start: s.start, end: s.end, text: s.text, cue: i, ...(s.display ? { display: s.display } : {}) }));
  // 信心數字不公開：共用元件要的欄位用固定值補上（公開頁面不顯示信心，也不用它排序）
  const labels = new Map<string, Label>(
    Object.entries(b.labels).map(([id, l]) => [id, { id, function: l.function, functionConfidence: 1, functionProbs: {}, topic: l.topic, topicConfidence: 1, target: l.target, targetConfidence: 1, defenseType: l.defenseType, defenseConfidence: 1, ...(l.speechAct ? { speechAct: l.speechAct } : {}) }])
  );
  const v2 = b.version >= 2;
  const parent = new Map<string, string>(v2 ? Object.entries(b.labels).flatMap(([id, l]) => (l.repliesTo ? [[id, l.repliesTo] as [string, string]] : [])) : []);
  const follow = new Map<string, string>(v2 ? Object.entries(b.labels).flatMap(([id, l]) => (l.followUp ? [[id, l.followUp] as [string, string]] : [])) : []);
  const judgments = new Map<string, JudgmentValue>(v2 ? Object.entries(b.judgments ?? {}) : []);
  const parentOf = (id: string) => parent.get(id) ?? null;
  const { chains, chainOf } = buildChains(sentences, parentOf);
  const byRoot = new Map(chains.map((c) => [c.id, c]));
  return {
    candidates,
    cands: labeled(candidates),
    who: (id) => whoOf(candidates, id),
    L: (kind, key) => NAMES[kind]?.[key] ?? key,
    sentences,
    labels,
    links: new Map(Object.entries(b.links)),
    eff: (id) => labels.get(id)?.function,
    hasExchanges: v2 && Array.isArray(b.sections),
    sections: v2 ? (b.sections ?? null) : null,
    parentOf,
    followUpOf: (id) => follow.get(id) ?? null,
    judgmentKeys: [...judgments.keys()],
    judgmentOf: (key) => judgments.get(key) ?? null,
    chainOf: (id) => byRoot.get(chainOf.get(id) ?? '') ?? null,
  };
}
