// 伺服器和網頁共用的資料形狀（和 data/<uuid>/ 裡存的檔案一致）：政見摘要的檔案。

/** 政見摘要裡的一項具體主張：text 是一句話，sentenceIds 是它依據的句子（候選人的政見句子） */
export interface SummaryIdea {
  text: string;
  sentenceIds: string[];
}

/** 一個政見方向（每位候選人最多三個），底下有幾項更具體的主張 */
export interface SummaryDirection {
  title: string;
  ideas: SummaryIdea[];
}

/** 一位候選人的摘要。inputIds 是做這份摘要時送出的句子（用來判斷摘要是否過時）；error 有值代表這位候選人失敗 */
export interface SummaryCandidate {
  id: string;
  inputIds: string[];
  truncated?: true;
  directions: SummaryDirection[];
  error?: string;
}

/** summary.json */
export interface SummaryFile {
  model: string;
  at: string;
  candidates: SummaryCandidate[];
  /** 這份摘要的語言模型請求花費合計（美元；接續時加上留下的） */
  modelCost?: number;
}
