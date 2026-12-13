export interface SummaryIdea {
  text: string;
  sentenceIds: string[];
}

export interface SummaryDirection {
  title: string;
  ideas: SummaryIdea[];
}

/** inputIds 是做這份摘要時送出的句子（用來判斷摘要是否過時） */
export interface SummaryCandidate {
  id: string;
  inputIds: string[];
  truncated?: true;
  directions: SummaryDirection[];
  error?: string;
}

export interface SummaryFile {
  model: string;
  at: string;
  candidates: SummaryCandidate[];
  modelCost?: number;
}
