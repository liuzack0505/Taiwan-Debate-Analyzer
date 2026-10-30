import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';

const isPair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'string');

// 使用者手動改類別：只改 overrides，不收標記結果
export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const o = (await readBody(request))?.overrides;
    if (!Array.isArray(o) || o.length > 50000 || !o.every(isPair)) throw badBody('overrides 格式不對');
    const saved = await runs.updateStageFile(params.id, 'analysis', (cur) => (cur ? { ...cur, overrides: o } : undefined));
    if (!saved) throw new runs.RunError('這筆還沒有分析結果', 409);
    return { ok: true };
  });
