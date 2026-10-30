import type { RequestHandler } from './$types';
import { cancelAnalysis } from '#lib/server/analysis.ts';
import { respond } from '#lib/server/http.ts';

export const POST: RequestHandler = ({ params }) =>
  respond(() => {
    cancelAnalysis(params.id);
    return { cancelling: true };
  }, { okStatus: 202 });
