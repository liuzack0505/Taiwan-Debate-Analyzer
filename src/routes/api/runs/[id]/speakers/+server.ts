import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { saveSpeakers } from '#lib/server/speakers/speakers-stage.ts';

export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => saveSpeakers(params.id, (await readBody(request)) || {}));
