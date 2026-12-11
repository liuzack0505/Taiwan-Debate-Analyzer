import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { startUnits } from '#lib/server/units-job.ts';

export const POST: RequestHandler = ({ params, request }) =>
  respond(
    async () => ({ run: await startUnits(params.id, { mode: ((await readBody(request)) || {}).mode ?? 'changed' }) }),
    { okStatus: 202 },
  );
