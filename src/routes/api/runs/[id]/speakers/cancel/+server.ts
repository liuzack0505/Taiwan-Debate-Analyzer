import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { cancelRequest } from '#lib/server/stage-jobs.ts';

export const POST: RequestHandler = ({ params }) =>
  respond(() => ({ cancelled: cancelRequest(params.id) }), { okStatus: 202 });
