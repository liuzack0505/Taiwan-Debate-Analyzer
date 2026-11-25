// 資料包（公開網站讀到的檔案）→ 共用元件要的資料：候選人、單位、類別（Map）、名稱，
// 交鋒（段落、每個單位的連線），和探索頁要的那一份（explore，唯讀）。資料包都當成現在的格式讀（第 6 版）
import type { ExploreSource } from '#lib/client/explore-source.ts';
import { labeled, whoOf, type Who } from '#lib/client/util.ts';
import { DEFENSE_LABELS, FUNCTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '#lib/shared/labels.ts';
import { exchangeView, pointChains, type ExchangeView, type Section } from '#lib/shared/exchanges.ts';
import type { Bundle, BundleSure } from '#lib/shared/publish.ts';
import type { Candidate, Label, Sentence, SummaryFile, UnitLink } from '#lib/shared/types.ts';

const NAMES: Record<string, Record<string, string>> = { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, section: SECTION_LABELS };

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
  const cands = labeled(candidates);
  const who = (id: string) => whoOf(candidates, id);
  const L = (kind: string, key: string) => NAMES[kind]?.[key] ?? key;
  const eff = (id: string) => labels.get(id)?.function;
  const sections = b.sections ?? null;
  const summary: SummaryFile | null = b.summary ? { model: '', at: '', candidates: b.summary.candidates.map((c) => ({ id: c.id, inputIds: [], directions: c.directions })) } : null;
  const exchanges = exchangeView(sentences, new Map<string, UnitLink>(Object.entries(b.links ?? {})));
  const hasExchanges = Boolean(b.links);
  // 卡片的一欄：資料包的 sure 給信心和有沒有複查過（使用者改過的欄位都沒有）
  const field = (value: string, sure?: BundleSure) => ({ value, model: value, changed: false, ...(sure?.conf !== undefined ? { conf: sure.conf } : {}), ...(sure?.rechecked ? { rechecked: true } : {}) });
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
      hasExchanges,
      points: b.points ? pointChains(b.points, exchanges) : null,
      summary,
      videoId: b.videoId ?? '',
      card: (id) => {
        const l = labels.get(id);
        const s = b.labels[id]?.sure;
        return l ? { fn: field(l.function, s?.function), topic: field(l.topic, s?.topic) } : null;
      },
    },
  };
}
