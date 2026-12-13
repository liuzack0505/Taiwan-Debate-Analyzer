import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';

export const GET: RequestHandler = ({ params }) => respond(() => runs.getRun(params.id));

export const DELETE: RequestHandler = ({ params }) =>
  respond(async () => {
    await runs.deleteRun(params.id);
    return { deleted: true };
  });
