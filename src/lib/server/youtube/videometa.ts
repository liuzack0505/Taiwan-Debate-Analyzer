import { getInnertube } from './innertube.ts';
import { state } from '../state.ts';

const TTL = 10 * 60 * 1000;
const cache = state.metaCache;

export interface VideoMeta {
  title: string;
  description: string;
}

interface YtLike {
  getInfo(
    videoId: string,
    opts: { client: string },
  ): Promise<{ basic_info?: { title?: string; short_description?: string } }>;
}

// 影片標題與說明。失敗時回傳 null（不會讓講者切分失敗）
export async function getVideoMeta(
  videoId: string,
  {
    getYt = getInnertube as unknown as () => Promise<YtLike>,
    now = Date.now,
  }: { getYt?: () => Promise<YtLike>; now?: () => number } = {},
): Promise<VideoMeta | null> {
  if (process.env.DEBATE_TEST_META) return JSON.parse(process.env.DEBATE_TEST_META); // 只給測試用：不連 YouTube，直接用這份標題和說明
  const hit = cache.get(videoId);
  if (hit && now() - hit.at < TTL) return hit.meta;
  let meta: VideoMeta | null = null;
  try {
    const yt = await getYt();
    for (const client of ['IOS', 'ANDROID']) {
      try {
        const info = await yt.getInfo(videoId, { client });
        const title = info.basic_info?.title || '';
        const description = info.basic_info?.short_description || '';
        if (title || description) {
          meta = { title, description };
          break;
        }
      } catch {}
    }
  } catch {}
  if (meta) cache.set(videoId, { at: now(), meta });
  return meta;
}
