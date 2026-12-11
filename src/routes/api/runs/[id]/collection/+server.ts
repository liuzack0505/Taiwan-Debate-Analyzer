import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as collections from '#lib/server/collection-store.ts';

// PUT { collection }：把這筆分析移到這個分區；collection 是 null 就是移到未歸類
export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const b = await readBody(request);
    if (b?.collection !== null && typeof b?.collection !== 'string')
      throw badBody('collection 必須是分區的編號或 null');
    return { collections: await collections.moveRun(params.id, b.collection) };
  });
