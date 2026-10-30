import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import * as runs from '#lib/server/runs.ts';

export const POST: RequestHandler = ({ request }) =>
  respond(async () => {
    const b = await readBody(request);
    return { run: await runs.createRun({ source: b?.source, candidates: b?.candidates }) };
  });

export const GET: RequestHandler = () => respond(async () => ({ runs: await runs.listRuns() }));
