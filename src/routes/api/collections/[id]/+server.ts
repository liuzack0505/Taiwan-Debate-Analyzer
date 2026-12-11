import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import * as collections from '#lib/server/collection-store.ts';

// PATCH { name } 改名；DELETE 刪掉分區（它的分析回到未歸類）
export const PATCH: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const b = await readBody(request);
    return { collections: await collections.renameCollection(params.id, b?.name) };
  });

export const DELETE: RequestHandler = ({ params }) =>
  respond(async () => ({ collections: await collections.deleteCollection(params.id) }));
