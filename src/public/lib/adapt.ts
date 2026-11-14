// 資料包（公開網站讀到的檔案）→ 共用元件要的資料：候選人、單位、類別（Map）、名稱，
// 交鋒（段落、回應哪一個單位、追問、問題的判斷），和探索頁要的那一份（explore，唯讀）。資料包都當成現在的格式讀（第 2 版）
import type { ExploreSource } from '#lib/client/explore-source.ts';
import { labeled, whoOf, type Who } from '#lib/client/util.ts';
import { ANSWERED_LABELS, DEFENSE_LABELS, FOLLOW_UP_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, SECTION_LABELS, SPEECH_ACT_LABELS, TOPIC_LABELS } from '#lib/shared/labels.ts';
import { exchangeView, pointChains, type Section } from '#lib/shared/exchanges.ts';
import type { JudgmentValue } from '#lib/shared/label-edits.ts';
import type { Bundle } from '#lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile } from '#lib/shared/types.ts';

const NAMES: Record<string, Record<string, string>> = { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, speechAct: SPEECH_ACT_LABELS, answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, followUp: FOLLOW_UP_LABELS, section: SECTION_LABELS };

export interface View {
  candidates: Candidate[];
  cands: ReturnType<typeof labeled>;
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  sentences: Sentence[];
  labels: Map<string, Label>;
  eff: (id: string) => string | undefined;
  /** 有沒有交鋒（資料包有段落：分析過提問與交叉詰問） */
  hasExchanges: boolean;
  sections: Section[] | null;
  parentOf: (id: string) => string | null;
  followUpOf: (id: string) => string | null;
  judgmentKeys: string[];
  judgmentOf: (key: string) => JudgmentValue | null;
  /** 政見摘要（共用元件要的形狀）；沒有是 null */
  summary: SummaryFile | null;
  /** 探索頁要的資料（唯讀）：卡片沒有信心和模型的答案 */
  explore: ExploreSource;
}

export function toView(b: Bundle): View {
  const candidates: Candidate[] = b.candidates.map((c) => ({ id: c.id, number: c.number, name: c.name }));
  // 資料包沒有 cue：單位的位置當成 cue（資料包的段落也是用單位的位置）
  const sentences: Sentence[] = b.sentences.map((s, i) => ({ id: s.id, idx: i, speaker: s.speaker, start: s.start, end: s.end, text: s.text, cue: i }));
  // 信心數字不公開：共用元件要的欄位用固定值補上（公開頁面不顯示信心，也不用它排序）
  const labels = new Map<string, Label>(
    Object.entries(b.labels).map(([id, l]) => [id, { id, function: l.function, functionConfidence: 1, functionProbs: {}, topic: l.topic, topicConfidence: 1, target: l.target, targetConfidence: 1, defenseType: l.defenseType, defenseConfidence: 1, ...(l.speechAct ? { speechAct: l.speechAct } : {}) }])
  );
  const parent = new Map<string, string>(Object.entries(b.labels).flatMap(([id, l]) => (l.repliesTo ? [[id, l.repliesTo] as [string, string]] : [])));
  const follow = new Map<string, string>(Object.entries(b.labels).flatMap(([id, l]) => (l.followUp ? [[id, l.followUp] as [string, string]] : [])));
  const judgments = new Map<string, JudgmentValue>(Object.entries(b.judgments ?? {}));
  const parentOf = (id: string) => parent.get(id) ?? null;
  const cands = labeled(candidates);
  const who = (id: string) => whoOf(candidates, id);
  const L = (kind: string, key: string) => NAMES[kind]?.[key] ?? key;
  const eff = (id: string) => labels.get(id)?.function;
  const sections = b.sections ?? null;
  const judgmentKeys = [...judgments.keys()];
  const judgmentOf = (key: string) => judgments.get(key) ?? null;
  const followUpOf = (id: string) => follow.get(id) ?? null;
  const summary: SummaryFile | null = b.summary ? { model: '', at: '', candidates: b.summary.candidates.map((c) => ({ id: c.id, inputIds: [], directions: c.directions })) } : null;
  // 回合和連結的種類：和本機網站同一支規則，主持人和媒體的單位只知道是不是提問
  const hostQuestions = new Set(b.hostQuestions ?? []);
  const exchanges = exchangeView(sentences, sections, {
    speechActOf: (id) => labels.get(id)?.speechAct,
    hostActOf: (id) => (hostQuestions.has(id) ? 'question' : 'procedural'),
    isAttack: (id) => eff(id) === 'attack',
    parentOf,
  });
  const field = (value: string) => ({ value, model: value, changed: false });
  return {
    candidates,
    cands,
    who,
    L,
    sentences,
    labels,
    eff,
    hasExchanges: Array.isArray(b.sections),
    sections,
    parentOf,
    followUpOf,
    judgmentKeys,
    judgmentOf,
    summary,
    explore: {
      sentences,
      sections,
      cands,
      who,
      L,
      eff,
      viewLabels: labels,
      parentOf,
      judgmentKeys,
      judgmentOf,
      followUpOf,
      linkKind: exchanges.linkKind,
      isQuestion: exchanges.isQ,
      hasExchanges: Array.isArray(b.sections),
      points: b.points ? pointChains(b.points, parentOf) : null,
      summary,
      videoId: b.videoId ?? '',
      card: (id) => {
        const l = labels.get(id);
        return l ? { fn: field(l.function), topic: field(l.topic) } : null;
      },
    },
  };
}
