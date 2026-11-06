import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { publicSettings, saveSettings } from '#lib/server/settings.ts';

// 設定頁：GET 目前的設定（金鑰只有有沒有設定和最後 4 個字），PUT { 名稱: 值 } 存進 .env、馬上生效
export const GET: RequestHandler = () => respond(() => publicSettings());
export const PUT: RequestHandler = ({ request }) => respond(async () => saveSettings(await readBody(request)));
