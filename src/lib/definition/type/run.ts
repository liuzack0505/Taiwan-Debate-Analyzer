import type { STAGES } from '../stages.ts';
import type { Candidate } from './speaker.ts';

export type StageName = (typeof STAGES)[number];

export type StageStatus = 'pending' | 'running' | 'done' | 'failed';

export interface StageState {
  status: StageStatus;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  /** 只在回應裡出現：進行中步驟的進度（記憶體） */
  progress?: Progress | null;
}

export type SourceKind = 'youtube' | 'paste' | 'sample';

export interface RunSource {
  kind: SourceKind;
  url?: string;
  videoId?: string;
  title?: string;
  confirmed?: boolean;
  reference?: { timestamps: boolean; punctuation: boolean };
}

export interface Run {
  version: number;
  id: string;
  createdAt: string;
  updatedAt: string;
  source: RunSource;
  candidates: Candidate[];
  moderator?: string;
  stages: Record<StageName, StageState>;
  /** 只在回應裡出現（記憶體裡的進度），不會寫進 run.json */
  progress?: Progress | null;
}

export interface Progress {
  stage?: string;
  done?: number;
  total?: number;
  [key: string]: unknown;
}
