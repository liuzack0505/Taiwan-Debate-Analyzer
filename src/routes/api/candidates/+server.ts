import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { candidatesForUrl } from '#lib/server/speakers/speakers-stage.ts';

// 來源表單的第一步：讀影片的標題和說明，找出候選人和主持人給使用者確認（server/speakers/speakers-stage.ts；不建立紀錄、不下載音訊）
export const POST: RequestHandler = ({ request }) =>
  respond(async () => candidatesForUrl(((await readBody(request)) || {}).url), { logAll: true });
