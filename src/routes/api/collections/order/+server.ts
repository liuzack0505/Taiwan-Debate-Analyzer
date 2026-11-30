import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import * as collections from '#lib/server/collection-store.ts';

// PUT { ids }：分區的新順序，每一個分區剛好一次
export const PUT: RequestHandler = ({ request }) =>
  respond(async () => {
    const b = await readBody(request);
    return { collections: await collections.orderCollections(b?.ids) };
  });
