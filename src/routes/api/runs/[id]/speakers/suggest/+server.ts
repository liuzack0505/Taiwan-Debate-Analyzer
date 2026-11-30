import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { suggestAgain } from '#lib/server/speakers/speakers-stage.ts';

// 用講者模型重新產生建議的換人點和段落種類（server/speakers/speakers-stage.ts）；按「取消」就停，什麼都不存
export const POST: RequestHandler = ({ params }) => respond(() => suggestAgain(params.id));
