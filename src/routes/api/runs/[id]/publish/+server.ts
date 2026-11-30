import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import * as pub from '#lib/server/publish-store.ts';
import * as runs from '#lib/server/runs.ts';

// 發佈到 examples 資料夾（公開網站的資料）：GET 看現在的狀態，POST 發佈（或重新發佈），DELETE 取消發佈
// 分析沒做完的 POST 回 409；不合法的編號 400；沒有這筆 404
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
