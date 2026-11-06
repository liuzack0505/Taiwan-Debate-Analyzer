// 每一步的粗估：token 數和花費（美元）。只用頁面已經有的數字（字數、句數、輪數），不呼叫任何服務。
// 語言模型的價錢用 Claude Haiku 5.5（OpenRouter：輸入每百萬 token US$0.10、輸出 US$0.50）；
// 這一步用的不是 Haiku 5.5 時只給 token 數。常數對過 2026-11-06 TVBS 那場的實際花費（test/estimates.test.ts）。

export const DEFAULT_TEXT_MODEL = 'anthropic/claude-haiku-5.5';
const HAIKU_IN = 0.1 / 1e6;
const HAIKU_OUT = 0.5 / 1e6;
/** 中文一個字大約幾個 token（和分析的粗估一樣） */
const TOKENS_PER_CHAR = 1.3;

export interface Estimate {
  tokens: number;
  /** null：模型不是 Haiku 5.5，不知道價錢 */
  usd: number | null;
}

const haiku = (model: string | null | undefined, tokensIn: number, tokensOut: number): Estimate => ({
  tokens: Math.round(tokensIn + tokensOut),
  usd: model === DEFAULT_TEXT_MODEL ? tokensIn * HAIKU_IN + tokensOut * HAIKU_OUT : null,
});

/** 雲端轉錄（MAI-Transcribe-2）：每小時音訊約 US$0.10 */
export const TRANSCRIBE_USD_PER_HOUR = 0.1;
export const transcriptionCost = (seconds: number): number => (seconds / 3600) * TRANSCRIBE_USD_PER_HOUR;

/** 講者模型：送整份逐字稿的文字（每批 40 個說話段加前文），每個說話段回答講者和種類 */
export function turnModelEstimate(chars: number, model: string | null | undefined): Estimate {
  const batches = Math.max(1, Math.ceil(chars / 7500));
  return haiku(model, chars * TOKENS_PER_CHAR + batches * 1500, chars * 0.37);
}

/** 切分單位：每一輪一個請求（提示詞約 1200 token），回答每個單位從哪一句開始 */
export function unitSplitEstimate(chars: number, turns: number, model: string | null | undefined): Estimate {
  if (!turns) return { tokens: 0, usd: model === DEFAULT_TEXT_MODEL ? 0 : null };
  return haiku(model, chars * TOKENS_PER_CHAR + turns * 1200, chars * 1.04);
}

/** 政見摘要：每位候選人一個請求（提示詞約 2000 token），回答最多三個方向 */
export function summaryEstimate(chars: number, candidates: number, model: string | null | undefined): Estimate {
  if (!candidates) return { tokens: 0, usd: model === DEFAULT_TEXT_MODEL ? 0 : null };
  return haiku(model, chars * TOKENS_PER_CHAR + candidates * 2000, candidates * 2900);
}

/** 逐句分類（Jev）：每句送本文和前文，加上每句約 520 token 的指示；每百萬 token 約 US$0.042 */
export function classifyEstimate(chars: number, items: number): Estimate {
  const tokens = Math.round(chars * TOKENS_PER_CHAR + items * 520);
  return { tokens, usd: (tokens / 1e6) * 0.042 };
}

const usdText = (usd: number) => (usd < 0.01 ? '0.01 以下' : usd.toFixed(2));
/** 「粗估約 X 萬 token，約 US$Y。」；不知道價錢時只有 token */
export const formatEstimate = (e: Estimate): string => `粗估約 ${(e.tokens / 1e4).toFixed(1)} 萬 token${e.usd === null ? '' : `，約 US$${usdText(e.usd)}`}。`;
export const formatUsd = (usd: number): string => `US$${usdText(usd)}`;
