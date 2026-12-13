import type { RequestHandler } from './$types';
import { startAnalysis } from '#lib/server/analysis/analysis-job.ts';
import { readBody, respond } from '#lib/server/http.ts';

export const POST: RequestHandler = ({ params, request }) =>
  respond(
    async () => ({ run: await startAnalysis(params.id, { mode: (await readBody(request))?.mode ?? 'restart' }) }),
    { okStatus: 202 },
  );
