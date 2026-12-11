import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';

// 範例資料（和舊的貼上逐字稿）：逐字稿由瀏覽器給，存下來並把「抓逐字稿」標成完成
export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const b = (await readBody(request)) || {};
    if (!Array.isArray(b.cues) || !b.cues.length || b.cues.length > 20000) throw badBody('cues 需為 1–20000 筆');
    if (
      !b.cues.every(
        (c: { text?: unknown; start?: unknown; end?: unknown }) =>
          typeof c?.text === 'string' && Number.isFinite(c.start) && (c.end === undefined || Number.isFinite(c.end)),
      )
    )
      throw badBody('cues 格式不對');
    const title = typeof b.title === 'string' ? b.title.slice(0, 300) : undefined;
    const data = {
      title,
      lang: b.lang ?? null,
      auto: b.auto ?? null,
      via: typeof b.via === 'string' ? b.via : null,
      cues: b.cues,
    };
    return { run: await runs.completeStage(params.id, 'transcript', data, { source: title ? { title } : {} }) };
  });
