import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import { ModelCallError, mockMode, modelsOn } from '#lib/server/model-call.ts';
import { identifyCandidates } from '#lib/server/speakers.ts';
import { getVideoMeta } from '#lib/server/videometa.ts';
import { parseVideoId } from '#lib/server/youtube.ts';

// 來源表單的第一步：讀影片的標題和說明，找出候選人和主持人給使用者確認（不建立紀錄、不下載音訊）。
// 找不到或模型出錯都不擋住：回傳空的清單和原因，使用者可以自己加。網頁關掉也照樣做完（只是沒人看結果）
export const POST: RequestHandler = ({ request }) =>
  respond(
    async () => {
      const b = (await readBody(request)) || {};
      const videoId = parseVideoId(b.url);
      if (!videoId) throw badBody('看不出這是 YouTube 影片網址');
      const meta = await getVideoMeta(videoId);
      let found: { candidates: unknown[]; moderator: string | null } = { candidates: [], moderator: null };
      let warning: string | null = null;
      if (!meta) warning = '讀不到這部影片的標題和說明，請自己加入候選人';
      else if (!modelsOn()) warning = (mockMode() ? '模擬模式（MOCK=1）不送語言模型的請求，所以沒有自動找候選人；請自己加入候選人' : '沒有設定 OPENROUTER_API_KEY，所以沒有自動找候選人；請自己加入候選人');
      else {
        try {
          const r = await identifyCandidates({ meta, cues: [] });
          found = r;
          if (r.cost) console.log(`找候選人花費約 US$${r.cost.toFixed(4)}（還沒有分析，沒有地方存）`);
        } catch (e) {
          if (!(e instanceof ModelCallError)) throw e;
          warning = e.message;
        }
      }
      return { videoId, title: meta?.title ?? null, candidates: found.candidates, moderator: found.moderator ?? null, warning };
    },
    { logAll: true }
  );
