import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import * as collections from '#lib/server/collection-store.ts';

export const PUT: RequestHandler = ({ request }) =>
  respond(async () => {
    const b = await readBody(request);
    return { collections: await collections.orderCollections(b?.ids) };
  });
