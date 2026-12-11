import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { suggestAgain } from '#lib/server/speakers/speakers-stage.ts';

export const POST: RequestHandler = ({ params }) => respond(() => suggestAgain(params.id));
