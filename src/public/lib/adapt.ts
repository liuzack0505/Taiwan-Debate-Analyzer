// 資料包（公開網站讀到的檔案）→ 共用元件要的資料：候選人、單位、類別（Map）、名稱，
// 交鋒（段落、每個單位的連線、反應的種類、問題的判斷），和探索頁要的那一份（explore，唯讀）。資料包都當成現在的格式讀（第 4 版）
import type { ExploreSource } from '#lib/client/explore-source.ts';
import { labeled, whoOf, type Who } from '#lib/client/util.ts';
import { ANSWERED_LABELS, DEFENSE_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, REACTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '#lib/shared/labels.ts';
import { exchangeView, pointChains, type ExchangeView, type Section } from '#lib/shared/exchanges.ts';
import type { JudgmentValue } from '#lib/shared/label-edits.ts';
import type { Bundle } from '#lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile, UnitLink } from '#lib/shared/types.ts';

const NAMES: Record<string, Record<string, string>> = { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, reaction: REACTION_LABELS, section: SECTION_LABELS };

export interface View {
  candidates: Candidate[];
  cands: ReturnType<typeof labeled>;
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  sentences: Sentence[];
  labels: Map<string, Label>;
  eff: (id: string) => string | undefined;
  /** 有沒有交鋒（資料包有段落：分析過交鋒） */
  hasExchanges: boolean;
  sections: Section[] | null;
  /** 交鋒：和本機網站同一支，從資料包的連線算 */
  exchanges: ExchangeView;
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
    Object.entries(b.labels).map(([id, l]) => [id, { id, function: l.function, functionConfidence: 1, functionProbs: {}, topic: l.topic, topicConfidence: 1, target: l.target, targetConfidence: 1, defenseType: l.defenseType, defenseConfidence: 1 }])
  );
  const judgments = new Map<string, JudgmentValue>(Object.entries(b.judgments ?? {}));
  const reactions = new Map<string, string>(Object.entries(b.reactions ?? {}));
  const cands = labeled(candidates);
  const who = (id: string) => whoOf(candidates, id);
  const L = (kind: string, key: string) => NAMES[kind]?.[key] ?? key;
  const eff = (id: string) => labels.get(id)?.function;
  const sections = b.sections ?? null;
  const judgmentKeys = [...judgments.keys()];
  const judgmentOf = (key: string) => judgments.get(key) ?? null;
  const summary: SummaryFile | null = b.summary ? { model: '', at: '', candidates: b.summary.candidates.map((c) => ({ id: c.id, inputIds: [], directions: c.directions })) } : null;
  const exchanges = exchangeView(sentences, new Map<string, UnitLink>(Object.entries(b.links ?? {})));
  const hasExchanges = Boolean(b.links);
  const field = (value: string) => ({ value, model: value, changed: false });
  return {
    candidates,
    cands,
    who,
    L,
    sentences,
    labels,
    eff,
    hasExchanges,
    sections,
    exchanges,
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
      exchanges,
      judgmentKeys,
      judgmentOf,
      reactionOf: (id) => reactions.get(id) ?? null,
      hasExchanges,
      points: b.points ? pointChains(b.points, exchanges) : null,
      summary,
      videoId: b.videoId ?? '',
      card: (id) => {
        const l = labels.get(id);
        return l ? { fn: field(l.function), topic: field(l.topic) } : null;
      },
    },
  };
}
