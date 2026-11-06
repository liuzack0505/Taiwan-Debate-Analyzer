import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { cancelUnits } from '#lib/server/units.ts';

export const POST: RequestHandler = ({ params }) =>
  respond(() => {
    cancelUnits(params.id);
    return { cancelling: true };
  }, { okStatus: 202 });
