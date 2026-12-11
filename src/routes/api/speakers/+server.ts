import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { discoverSpeakers } from '#lib/server/speakers/speakers-stage.ts';

export const POST: RequestHandler = ({ request }) =>
  respond(async () => discoverSpeakers((await readBody(request)) || {}), { logAll: true });
