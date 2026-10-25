import { getInnertube } from './innertube.js';

const TTL = 10 * 60 * 1000;
const cache = new Map();

// 影片標題與說明。失敗時回傳 null（不會讓講者切分失敗）
export async function getVideoMeta(videoId, { getYt = getInnertube, now = Date.now } = {}) {
  const hit = cache.get(videoId);
  if (hit && now() - hit.at < TTL) return hit.meta;
  let meta = null;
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
