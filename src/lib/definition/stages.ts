// 一筆分析的五個步驟（CONTEXT.md 的 Stage）：順序和名字只寫在這裡，伺服器和網頁共用。純資料，沒有 I/O
import type { StageName } from './type/run.ts';

/** 依序：抓逐字稿 → 講者 → 切分單位（使用者按了才做）→ Jev 分類 → 政見摘要（使用者要了才做） */
export const STAGES = ['transcript', 'speakers', 'units', 'analysis', 'summary'] as const satisfies readonly StageName[];

export const STAGE_LABEL: Record<StageName, string> = { transcript: '影片來源', speakers: '講者與段落', units: '切分單位', analysis: '逐句分類', summary: '政見摘要' };

/** 這一步後面的步驟：這一步重新做完時，伺服器讓它們作廢 */
export const laterStages = (stage: StageName): StageName[] => STAGES.slice(STAGES.indexOf(stage) + 1);
