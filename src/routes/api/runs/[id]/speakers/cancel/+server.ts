import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { cancelSpeakerJob } from '#lib/server/speaker-jobs.ts';

// 停掉這一筆進行中的講者模型建議（第一次的講者與段落或「重新建議」）：停了就什麼都不存
export const POST: RequestHandler = ({ params }) =>
  respond(() => ({ cancelled: cancelSpeakerJob(params.id) }), { okStatus: 202 });
