import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { startSummary } from '#lib/server/summary-job.ts';

// 政見摘要（run 的第五個步驟）是伺服器上的背景工作：這個請求只負責啟動（回 202），之後網頁讀進度（GET /api/runs/:id/progress）和結果（GET /api/runs/:id）。
// mode：'restart'（預設）每位候選人都重做；'continue' 只做還沒有結果的候選人
export const POST: RequestHandler = ({ params, request }) =>
  respond(
    async () => ({ run: await startSummary(params.id, { mode: (await readBody(request))?.mode ?? 'restart' }) }),
    { okStatus: 202 },
  );
