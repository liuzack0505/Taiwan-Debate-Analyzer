// 元件測試用的分析（AnalysisView）：只給測試要的欄位，其他用預設值補上
import { attacksIn, type AnalysisView, type ViewLabel } from '#lib/web/shared/utils/analysis-view.ts';
import { labeled, whoOf } from '#lib/web/util.ts';
import { exchangeView } from '#lib/rule/exchanges.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Sentence } from '#lib/definition/type/unit.ts';

export interface ViewOver extends Partial<Omit<AnalysisView, 'labels' | 'byId' | 'attacks'>> {
  /** 候選人（沒給 cands 和 who 就從這裡算） */
  candidates?: Candidate[];
  units?: Sentence[];
  /** 標記；沒給 eff 就用它的 function 當類別 */
  labels?: ReadonlyMap<string, ViewLabel & { function?: string }>;
  /** 交鋒只換掉 repliesTo（其他是沒有連線的交鋒） */
  repliesTo?: (id: string) => string[];
}

export function viewOf(over: ViewOver = {}): AnalysisView {
  const { candidates = [], repliesTo, ...rest } = over;
  const units = over.units ?? [];
  const labels = over.labels ?? new Map();
  const base = over.exchanges ?? exchangeView(units, new Map());
  const view: AnalysisView = {
    sections: null,
    L: (_kind, key) => key,
    eff: (id) => labels.get(id)?.function,
    points: null,
    summary: null,
    videoId: '',
    card: () => null,
    ...rest,
    units,
    labels,
    exchanges: repliesTo ? { ...base, repliesTo } : base,
    byId: new Map(units.map((s) => [s.id, s])),
    cands: over.cands ?? labeled(candidates),
    who: over.who ?? ((id) => whoOf(candidates, id)),
    attacks: (attacker, target, subset) => attacksIn(view, attacker, target, subset),
  };
  return view;
}
