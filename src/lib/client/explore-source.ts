// 探索頁要的資料：本機網站從 app（AppState）給，公開網站從資料包給（src/public/lib/adapt.ts）。
// 探索頁只讀這個物件，不知道資料從哪裡來。探索頁是唯讀的：回答的判斷在逐句分類的「討論點」分頁改
import type { ExchangeView, PointChain, Section } from '../shared/exchanges.ts';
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
  /** 交鋒：從每個單位的連線算的（誰回應誰、攻擊的回應） */
  exchanges: ExchangeView;
  judgmentKeys: string[];
  judgmentOf: (key: string) => JudgmentValue | null;
  /** 反應的種類（接受、質疑、再問一次）；不是反應或沒有判斷是 null */
  reactionOf: (id: string) => string | null;
  /** 有沒有分析過交鋒 */
  hasExchanges: boolean;
  /** 討論點（依時間；每個當成一條鏈，有標題）；這份分析沒有整理過是 null */
  points: PointChain[] | null;
  summary: SummaryFile | null;
  videoId: string;
  /** 滑鼠停在單位上的卡片（類別和主題）；沒有分類的單位是 null */
  card: (id: string) => { fn: CardField; topic: CardField } | null;
}
