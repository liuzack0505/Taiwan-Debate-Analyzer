// 探索頁要的資料：本機網站從 app（AppState）給，公開網站從資料包給（src/public/lib/adapt.ts）。
// 探索頁只讀這個物件，不知道資料從哪裡來；沒有 edit 就是唯讀（沒有任何修改的控制項）
import type { LinkKind, Section } from '../shared/exchanges.ts';
import type { CardField } from '../shared/explore.ts';
import type { JudgmentValue } from '../shared/label-edits.ts';
import type { Label, Sentence, SummaryFile } from '../shared/types.ts';
import type { Who } from './util.ts';

/** 使用者在探索頁能做的修正（本機網站才有） */
export interface ExploreEdit {
  /** 「這不是回應」：這個單位的上層改成沒有 */
  unlink: (id: string) => void;
  /** 復原：這個單位回應誰回到模型的答案 */
  restore: (id: string) => void;
  /** 使用者改過這個單位回應誰 */
  linkEdited: (id: string) => boolean;
  /** 模型給這個單位的上層 */
  modelParent: (id: string) => string | null | undefined;
  /** 使用者改的上層（'none' 是不回應）；沒改過是 undefined */
  userParent: (id: string) => string | undefined;
  setVerdict: (key: string, answered: string) => void;
  modelVerdict: (key: string) => string | null;
  verdictEdited: (key: string) => boolean;
  /** 離開這一頁之前把還沒存的修正存好 */
  flush: () => void | Promise<void>;
}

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
  summary: SummaryFile | null;
  videoId: string;
  /** 滑鼠停在單位上的卡片（類別和主題）；沒有分類的單位是 null */
  card: (id: string) => { fn: CardField; topic: CardField } | null;
  edit?: ExploreEdit;
}
