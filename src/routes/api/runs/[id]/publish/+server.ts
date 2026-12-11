import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import * as pub from '#lib/server/publish-store.ts';
import * as runs from '#lib/server/runs.ts';

export const GET: RequestHandler = ({ params }) => respond(async () => pub.publishState(params.id));

export const POST: RequestHandler = ({ params }) =>
  respond(async () => {
    const entry = await pub.publish(params.id);
    return { state: 'current', publishedAt: entry.publishedAt };
  });

export const DELETE: RequestHandler = ({ params }) =>
  respond(async () => {
    await runs.getRun(params.id); // 沒有這筆就 404（也檢查編號）
    await pub.unpublish(params.id);
    return { state: 'none' };
  });
