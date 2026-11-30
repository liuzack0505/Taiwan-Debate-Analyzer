import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import * as collections from '#lib/server/collection-store.ts';

// 分區清單（照使用者排的順序）；POST { name } 在最後加一個分區
export const GET: RequestHandler = () => respond(async () => ({ collections: await collections.readCollections() }));

export const POST: RequestHandler = ({ request }) =>
  respond(async () => {
    const b = await readBody(request);
    return { collections: await collections.createCollection(b?.name) };
  });
