// 影片網址 → 影片編號（首頁的表單和伺服器共用）。逐字稿由來源表單處理（server/transcript/source.ts）：對照逐字稿或雲端語音辨識，不抓 YouTube 字幕。
export function parseVideoId(input: unknown): string | null {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1, 12);
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/\/(?:live|shorts|embed)\/([\w-]{11})/);
    if (m) return m[1];
  } catch {}
  return null;
}
