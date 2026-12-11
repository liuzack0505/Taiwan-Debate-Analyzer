import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { saveSpeakers } from '#lib/server/speakers/speakers-stage.ts';

// 存講者標記（候選人和換人點），或範例資料自帶的講者（server/speakers/speakers-stage.ts）。講者變了之後的分析結果會作廢
export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => saveSpeakers(params.id, (await readBody(request)) || {}));
