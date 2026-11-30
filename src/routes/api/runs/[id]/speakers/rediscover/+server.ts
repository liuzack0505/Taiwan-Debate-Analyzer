import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { rediscover } from '#lib/server/speakers/speakers-stage.ts';

// 重新找候選人和建議的換人點，併進這筆已存的結果（server/speakers/speakers-stage.ts）；按「取消」或刪除分析就停，什麼都不存
export const POST: RequestHandler = ({ params }) => respond(() => rediscover(params.id));
