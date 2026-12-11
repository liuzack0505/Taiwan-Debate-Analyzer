import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { discoverSpeakers } from '#lib/server/speakers/speakers-stage.ts';

// 第一次的講者與段落：找候選人，再用講者模型建議換人點和段落種類（server/speakers/speakers-stage.ts）。網頁關掉也照樣做完，有 runId 時結果存進那筆
export const POST: RequestHandler = ({ request }) =>
  respond(async () => discoverSpeakers((await readBody(request)) || {}), { logAll: true });
