import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { startUnits } from '#lib/server/units-job.ts';

// 切分單位（run 的第三個步驟）是伺服器上的背景工作：這個請求只負責啟動（回 202），之後網頁讀進度（GET /api/runs/:id/progress）和結果（GET /api/runs/:id）。
// mode changed（預設）：只切還沒有單位的輪次，每一輪都有單位就不送任何請求、直接算做完；mode all：丟掉存好的單位，每一輪都重切
export const POST: RequestHandler = ({ params, request }) =>
  respond(
    async () => ({ run: await startUnits(params.id, { mode: ((await readBody(request)) || {}).mode ?? 'changed' }) }),
    { okStatus: 202 },
  );
