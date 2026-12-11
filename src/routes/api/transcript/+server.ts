import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { startTranscription } from '#lib/server/transcript/transcription.ts';

// 開始轉錄：檢查通過就建立（或接續）這筆分析、標成進行中，馬上回 202 { runId, run }；轉錄在伺服器背景繼續，
// 網頁輪詢 GET /api/runs/:id/progress 看進度，關掉網頁不會停止。取消用 POST /api/runs/:id/transcript/cancel
export const POST: RequestHandler = ({ request }) =>
  respond(async () => startTranscription((await readBody(request)) || {}), { okStatus: 202 });
