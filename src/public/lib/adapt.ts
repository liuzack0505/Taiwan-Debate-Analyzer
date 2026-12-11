// 資料包（公開網站讀到的檔案）→ 共用元件要的分析（AnalysisView，唯讀，算一次）。
// 只有這個檔知道資料包的格式。資料包都當成現在的格式讀（第 6 版）
import { attacksIn, type AnalysisView, type ViewLabel } from '#lib/web/shared/utils/analysis-view.ts';
import { labeled, whoOf } from '#lib/web/util.ts';
import { DEFENSE_LABELS, FUNCTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '#lib/definition/label.ts';
import { exchangeView, pointChains } from '#lib/rule/exchanges.ts';
import type { Bundle, BundleSure } from '#lib/rule/publish.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Sentence, UnitLink } from '#lib/definition/type/unit.ts';

const NAMES: Record<string, Record<string, string>> = {
  function: FUNCTION_LABELS,
  topic: TOPIC_LABELS,
  defense: DEFENSE_LABELS,
  section: SECTION_LABELS,
};

export function bundleView(b: Bundle): AnalysisView {
  const candidates: Candidate[] = b.candidates.map((c) => ({ id: c.id, number: c.number, name: c.name }));
  // 資料包沒有 cue：單位的位置當成 cue（資料包的段落也是用單位的位置）
  const units: Sentence[] = b.sentences.map((s, i) => ({
    id: s.id,
    idx: i,
    speaker: s.speaker,
    start: s.start,
    end: s.end,
    text: s.text,
    cue: i,
  }));
  // 資料包的類別已經是有效類別（使用者改過的優先），細節也是改過之後的
  const labels = new Map<string, ViewLabel>(
    Object.entries(b.labels).map(([id, l]) => [id, { topic: l.topic, target: l.target, defenseType: l.defenseType }]),
  );
  const exchanges = exchangeView(units, new Map<string, UnitLink>(Object.entries(b.links ?? {})));
  const summary: SummaryFile | null = b.summary
    ? {
        model: '',
        at: '',
        candidates: b.summary.candidates.map((c) => ({ id: c.id, inputIds: [], directions: c.directions })),
      }
    : null;
  // 卡片的一欄：資料包的 sure 給信心和有沒有複查過（使用者改過的欄位都沒有）
  const field = (value: string, sure?: BundleSure) => ({
    value,
    model: value,
    changed: false,
    ...(sure?.conf !== undefined ? { conf: sure.conf } : {}),
    ...(sure?.rechecked ? { rechecked: true } : {}),
  });
  const view: AnalysisView = {
    units,
    byId: new Map(units.map((s) => [s.id, s])),
    sections: b.sections ?? null,
    cands: labeled(candidates),
    who: (id) => whoOf(candidates, id),
    L: (kind, key) => NAMES[kind]?.[key] ?? key,
    eff: (id) => b.labels[id]?.function,
    labels,
    exchanges,
    points: b.points ? pointChains(b.points, exchanges) : null,
    summary,
    videoId: b.videoId ?? '',
    card: (id) => {
      const l = b.labels[id];
      return l ? { fn: field(l.function, l.sure?.function), topic: field(l.topic, l.sure?.topic) } : null;
    },
    attacks: (attacker, target, subset) => attacksIn(view, attacker, target, subset),
  };
  return view;
}
