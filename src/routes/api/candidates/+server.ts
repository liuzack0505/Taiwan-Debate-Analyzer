import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { candidatesForUrl } from '#lib/server/speakers/speakers-stage.ts';

export const POST: RequestHandler = ({ request }) =>
  respond(async () => candidatesForUrl(((await readBody(request)) || {}).url), { logAll: true });
