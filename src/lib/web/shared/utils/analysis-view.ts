// 這個檔不 import AppState（公開網站的程式不能帶到它）
import { attackPairs, type AttackItem } from './attacks.ts';
import type { ExchangeView, PointChain, Section } from '#lib/rule/exchanges.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';
import type { Who } from '../../util.ts';

/** 類別只從 eff 讀 */
export type ViewLabel = Pick<Label, 'topic' | 'target' | 'defenseType'>;

export interface CardField {
  value: string;
  model: string;
  conf?: number;
  changed: boolean;
  jev?: string;
  rechecked?: boolean;
}
const jevOf = (l: Label, f: 'function' | 'topic'): { jev?: string } =>
  l.recheck?.[f] !== undefined && l.recheck[f] !== l[f] ? { jev: l.recheck[f] } : {};
export function unitCard(
  id: string,
  {
    labels,
    overrides,
    edits,
  }: {
    labels: ReadonlyMap<string, Label>;
    overrides: ReadonlyMap<string, string>;
    edits: ReadonlyMap<string, { topic?: string }>;
  },
): { fn: CardField; topic: CardField } | null {
  const l = labels.get(id);
  if (!l) return null;
  const fn = overrides.get(id);
  const topic = edits.get(id)?.topic;
  return {
    fn: {
      value: fn ?? l.function,
      model: l.function,
      conf: l.functionConfidence,
      changed: fn !== undefined && fn !== l.function,
      ...jevOf(l, 'function'),
    },
    topic: {
      value: topic ?? l.topic,
      model: l.topic,
      conf: l.topicConfidence,
      changed: topic !== undefined && topic !== l.topic,
      ...jevOf(l, 'topic'),
    },
  };
}

export interface UnitCard {
  fn: CardField;
  topic: CardField;
}

export interface AnalysisView {
  units: Sentence[];
  byId: ReadonlyMap<string, Sentence>;
  sections: Section[] | null;
  cands: Who[];
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  eff: (id: string) => string | undefined;
  labels: ReadonlyMap<string, ViewLabel>;
  exchanges: ExchangeView;
  /** 這份分析沒有整理過是 null */
  points: PointChain[] | null;
  summary: SummaryFile | null;
  videoId: string;
  card: (id: string) => UnitCard | null;
  attacks: (attacker: string, target: string, units?: Sentence[]) => AttackItem[];
}

export function attacksIn(
  v: Pick<AnalysisView, 'units' | 'labels' | 'eff' | 'exchanges'>,
  attacker: string,
  target: string,
  units?: Sentence[],
): AttackItem[] {
  return attackPairs({
    sentences: units ?? v.units,
    labels: v.labels,
    eff: v.eff,
    repliesTo: v.exchanges.repliesTo,
    attacker,
    target,
  });
}

export interface LiveSource {
  results: {
    exploreUnits: Sentence[];
    unitsById: ReadonlyMap<string, Sentence>;
    labels: ReadonlyMap<string, Label>;
    overrides: ReadonlyMap<string, string>;
    edits: ReadonlyMap<string, { topic?: string }>;
    viewLabels: ReadonlyMap<string, Label>;
    exchanges: ExchangeView;
    points: unknown[] | null;
    pointChains: PointChain[];
    summary: SummaryFile | null;
    eff: (id: string) => string | undefined;
  };
  assignment: { sections: Section[] | null };
  cands: Who[];
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  source: { videoId?: string } | null;
}

/** 每一項都轉給 AppState（讀的時候才取值，所以跟著狀態變） */
export function liveView(app: LiveSource): AnalysisView {
  const view: AnalysisView = {
    get units() {
      return app.results.exploreUnits;
    },
    get byId() {
      return app.results.unitsById;
    },
    get sections() {
      return app.assignment.sections;
    },
    get cands() {
      return app.cands;
    },
    who: (id) => app.who(id),
    L: (kind, key) => app.L(kind, key),
    eff: (id) => app.results.eff(id),
    get labels() {
      return app.results.viewLabels;
    },
    get exchanges() {
      return app.results.exchanges;
    },
    get points() {
      return app.results.points ? app.results.pointChains : null;
    },
    get summary() {
      return app.results.summary;
    },
    get videoId() {
      return app.source?.videoId ?? '';
    },
    card: (id) =>
      unitCard(id, { labels: app.results.labels, overrides: app.results.overrides, edits: app.results.edits }),
    attacks: (attacker, target, units) => attacksIn(view, attacker, target, units),
  };
  return view;
}
