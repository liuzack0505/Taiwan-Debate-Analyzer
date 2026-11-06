// 講者模型的建議（第一次的講者與段落，和「重新建議」）在一個請求裡跑完。網頁關掉不停（結果照樣存），
// 只有使用者按「取消」（POST /api/runs/:id/speakers/cancel）才停：停了就什麼都不存。
import { state } from './state.ts';

const jobs = state.speakerJobs;

/** 開始一份講者建議的工作：回傳它的 signal（取消時會 abort） */
export function startSpeakerJob(runId: string): AbortController {
  jobs.get(runId)?.abort.abort(); // 同一筆的舊工作不要了
  const ac = new AbortController();
  jobs.set(runId, { abort: ac });
  return ac;
}

export function endSpeakerJob(runId: string, ac: AbortController): void {
  if (jobs.get(runId)?.abort === ac) jobs.delete(runId);
}

export function cancelSpeakerJob(runId: string): boolean {
  const job = jobs.get(runId);
  if (!job) return false;
  job.abort.abort();
  jobs.delete(runId);
  return true;
}
