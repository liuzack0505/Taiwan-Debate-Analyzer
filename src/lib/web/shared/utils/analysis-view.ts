// 一份分析給共用元件看的樣子（統計、發言組成、攻擊矩陣、政見摘要、討論點、探索頁）。
// 本機網站用 liveView(app)：每一項都是讀的時候才從 AppState 取值，跟著狀態變；
// 公開網站用 bundleView(bundle)（src/public/lib/adapt.ts）：從資料包算一次，不會變。
// 兩邊從同一份分析要給出一樣的值（test/web/shared/analysis-view.test.ts 檢查）。
// 這個檔不 import AppState（公開網站的程式不能帶到它）
import { attackPairs, type AttackItem } from './attacks.ts';
import type { ExchangeView, PointChain, Section } from '#lib/rule/exchanges.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';
import type { Who } from '../../util.ts';

/** 元件從標記讀的欄位（改過細節之後的）。類別只從 eff 讀 */
export type ViewLabel = Pick<Label, 'topic' | 'target' | 'defenseType'>;

/** 滑鼠停在單位上的卡片：類別和主題。每個網站有自己的卡片 */
/** 浮動卡片的一項：顯示的值（使用者改過就是使用者的）、模型的答案和信心、有沒有改過 */
export interface CardField {
  value: string;
  model: string;
  /** 模型的信心；公開網站的資料沒有 */
  conf?: number;
  changed: boolean;
  /** 複查模型重選後和 Jev 不一樣時，Jev 原本的答案（信心 conf 是 Jev 的）；公開網站的資料沒有 */
  jev?: string;
  /** 公開網站：複查模型看過這一欄（卡片寫「Haiku已複查」，不寫重選前的答案） */
  rechecked?: boolean;
}
/** 複查模型把這個欄位改成和 Jev 不一樣的答案：Jev 原本的答案 */
const jevOf = (l: Label, f: 'function' | 'topic'): { jev?: string } =>
  l.recheck?.[f] !== undefined && l.recheck[f] !== l[f] ? { jev: l.recheck[f] } : {};
/** 滑鼠停在單位上的卡片內容：只有 Jev 分類那一次的類別和主題；沒有分類（主持人、其他人）就是 null */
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
  /** 依時間的單位，沒有略過的內容 */
  units: Sentence[];
  byId: ReadonlyMap<string, Sentence>;
  sections: Section[] | null;
  cands: Who[];
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  /** 有效類別：使用者改過的優先，不然是模型的 */
  eff: (id: string) => string | undefined;
  /** 主題、對象、防禦方式（改過細節之後的） */
  labels: ReadonlyMap<string, ViewLabel>;
  /** 交鋒：從每個單位的連線算的（誰回應誰、攻擊的回應） */
  exchanges: ExchangeView;
  /** 討論點（每個當成一條鏈，有標題）；這份分析沒有整理過是 null */
  points: PointChain[] | null;
  summary: SummaryFile | null;
  videoId: string;
  /** 滑鼠停在單位上的卡片；沒有分類的單位是 null */
  card: (id: string) => UnitCard | null;
  /** attacker 攻擊 target 的單位，附上 target 的回應（units 給了就只看這些單位，例如某一種段落） */
  attacks: (attacker: string, target: string, units?: Sentence[]) => AttackItem[];
}

/** 一份分析的單位、標記和交鋒 → 某一格的攻擊和回應（兩個網站都用這一支） */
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

/** liveView 從 AppState 讀的欄位：分析的結果（app.results）和講者的資料 */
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

/** 本機網站的分析：每一項都轉給 AppState（讀的時候才取值，所以跟著狀態變） */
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
