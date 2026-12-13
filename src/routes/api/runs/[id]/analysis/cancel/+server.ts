import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { cancelJob } from '#lib/server/stage-jobs.ts';

export const POST: RequestHandler = ({ params }) =>
  respond(
    () => {
      cancelJob(params.id, 'analysis');
      return { cancelling: true };
    },
    { okStatus: 202 },
  );
