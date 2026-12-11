import type { RequestHandler } from './$types';
import { startAnalysis } from '#lib/server/analysis/analysis-job.ts';
import { readBody, respond } from '#lib/server/http.ts';

// 分析（Jev 分類）是伺服器上的背景工作：這個請求只負責啟動（回 202），之後網頁只讀狀態，關掉網頁不會影響它。
// mode：'restart'（預設）從第 1 批重跑；'continue' 接續上次失敗或取消後留下的部分結果；'exchanges' 只重做交鋒的四個階段（分類留著）
export const POST: RequestHandler = ({ params, request }) =>
  respond(
    async () => ({ run: await startAnalysis(params.id, { mode: (await readBody(request))?.mode ?? 'restart' }) }),
    { okStatus: 202 },
  );
