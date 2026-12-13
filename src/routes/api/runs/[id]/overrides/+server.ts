import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import { parseEdits } from '#lib/rule/label-edits.ts';
import * as runs from '#lib/server/runs.ts';

const isPair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'string');

export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const b = (await readBody(request)) || {};
    const o = b.overrides;
    if (o !== undefined && (!Array.isArray(o) || o.length > 50000 || !o.every(isPair)))
      throw badBody('overrides 格式不對');
    const edits = b.edits === undefined ? undefined : parseEdits(b.edits);
    if (b.edits !== undefined && !edits) throw badBody('edits 格式不對');
    if (o === undefined && edits === undefined) throw badBody('overrides 格式不對');
    const saved = await runs.updateStageFile(params.id, 'analysis', (cur) =>
      cur
        ? { ...cur, ...(o !== undefined ? { overrides: o as [string, string][] } : {}), ...(edits ? { edits } : {}) }
        : undefined,
    );
    if (!saved) throw new runs.RunError('這筆還沒有分析結果', 409);
    return { ok: true };
  });
