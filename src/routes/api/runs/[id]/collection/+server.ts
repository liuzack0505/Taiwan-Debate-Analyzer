import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as collections from '#lib/server/collection-store.ts';

export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const b = await readBody(request);
    if (b?.collection !== null && typeof b?.collection !== 'string')
      throw badBody('collection 必須是分區的編號或 null');
    return { collections: await collections.moveRun(params.id, b.collection) };
  });
