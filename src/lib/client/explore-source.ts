// 探索頁要的資料：本機網站從 app（AppState）給，公開網站從資料包給（src/public/lib/adapt.ts）。
// 探索頁只讀這個物件，不知道資料從哪裡來。探索頁是唯讀的：修正在逐句分類的「討論點」分頁
import type { LinkKind, PointChain, Section } from '../shared/exchanges.ts';
import type { CardField } from '../shared/explore.ts';
import type { JudgmentValue } from '../shared/label-edits.ts';
import type { Label, Sentence, SummaryFile } from '../shared/types.ts';
import type { Who } from './util.ts';

export interface ExploreSource {
  /** 依時間的單位（略過的內容不在裡面也可以） */
  sentences: Sentence[];
  sections: Section[] | null;
  cands: Who[];
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  /** 有效類別（使用者改過的優先） */
  eff: (id: string) => string | undefined;
  /** 改過細節之後的標記 */
  viewLabels: Map<string, Label>;
  parentOf: (id: string) => string | null | undefined;
  judgmentKeys: string[];
  judgmentOf: (key: string) => JudgmentValue | null;
  followUpOf: (id: string) => string | null;
  linkKind: (child: string, parent: string) => LinkKind;
  isQuestion: (id: string) => boolean;
  /** 有沒有分析過回應 */
  hasExchanges: boolean;
  /** 討論點（兩個單位以上的，依時間；每個當成一條鏈，有標題）；這份分析沒有整理過是 null */
  points: PointChain[] | null;
  summary: SummaryFile | null;
  videoId: string;
  /** 滑鼠停在單位上的卡片（類別和主題）；沒有分類的單位是 null */
  card: (id: string) => { fn: CardField; topic: CardField } | null;
}
