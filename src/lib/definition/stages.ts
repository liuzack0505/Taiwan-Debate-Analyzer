import type { StageName } from './type/run.ts';

export const STAGES = ['transcript', 'speakers', 'units', 'analysis', 'summary'] as const;

export const STAGE_LABEL: Record<StageName, string> = {
  transcript: '影片來源',
  speakers: '講者與段落',
  units: '切分單位',
  analysis: '逐句分類',
  summary: '政見摘要',
};

export const laterStages = (stage: StageName): StageName[] => STAGES.slice(STAGES.indexOf(stage) + 1);
