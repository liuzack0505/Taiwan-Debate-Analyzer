import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { startSummary } from '#lib/server/summary-job.ts';

export const POST: RequestHandler = ({ params, request }) =>
  respond(
    async () => ({ run: await startSummary(params.id, { mode: (await readBody(request))?.mode ?? 'restart' }) }),
    { okStatus: 202 },
  );
