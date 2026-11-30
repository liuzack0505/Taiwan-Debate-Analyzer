// 伺服器和網頁共用的資料形狀（和 data/<uuid>/ 裡存的檔案一致）：一筆分析（run）：來源、候選人、五個步驟的狀態、進度。
import type { STAGES } from '../stages.ts';
import type { Candidate } from './speaker.ts';

/** 五個步驟的名字：從 STAGES（definition/stages.ts）來，名字只寫在那裡 */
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

/** run.json */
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

/** 進行中步驟的進度（只在記憶體） */
export interface Progress {
  stage?: string;
  done?: number;
  total?: number;
  [key: string]: unknown;
}
