import type { RequestHandler } from './$types';
import { badBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';

export const GET: RequestHandler = ({ params }) =>
  respond(() => {
    if (!runs.isRunId(params.id)) throw badBody('不合法的分析編號');
    return runs.liveProgress(params.id);
  });
