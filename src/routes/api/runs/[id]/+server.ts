import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';

export const GET: RequestHandler = ({ params }) => respond(() => runs.getRun(params.id));

// 刪除這次分析：停掉進行中的步驟、取消發佈、刪掉資料夾
export const DELETE: RequestHandler = ({ params }) =>
  respond(async () => {
    await runs.deleteRun(params.id);
    return { deleted: true };
  });
