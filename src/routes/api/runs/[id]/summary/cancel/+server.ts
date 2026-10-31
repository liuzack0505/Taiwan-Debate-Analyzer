import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { cancelSummary } from '#lib/server/summary-job.ts';

export const POST: RequestHandler = ({ params }) =>
  respond(() => {
    cancelSummary(params.id);
    return { cancelling: true };
  }, { okStatus: 202 });
