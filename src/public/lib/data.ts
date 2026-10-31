// 公開網站讀資料：瀏覽器用 fetch 讀 examples/ 裡的檔案；建置（預先產生頁面）時直接讀檔案。只讀，沒有任何寫入或 API
import { href } from './paths.ts';
import type { Bundle } from '#lib/shared/publish.ts';

export interface IndexEntry {
  id: string;
  title: string;
  videoId: string | null;
  candidates: string[];
  duration: number;
  publishedAt: string;
}
type Fetch = typeof fetch;

async function readExample(name: string, fetchFn: Fetch): Promise<unknown> {
  if (import.meta.env.SSR) {
    const { readFile } = await import('node:fs/promises');
    const path = await import('node:path');
    const dir = path.resolve(process.env.EXAMPLES_DIR || 'examples');
    return JSON.parse(await readFile(path.join(dir, name), 'utf8'));
  }
  const res = await fetchFn(href(`/examples/${name}`));
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

// 發佈的分析清單（最新的在前）。檔案不存在在建置時當成空的；瀏覽器讀不到就是 null（頁面說讀不到）
export async function loadIndex(fetchFn: Fetch): Promise<IndexEntry[] | null> {
  try {
    const list = await readExample('index.json', fetchFn);
    return Array.isArray(list) ? (list as IndexEntry[]) : null;
  } catch {
    return import.meta.env.SSR ? [] : null; // 建置時沒有發佈過就是空的清單
  }
}

export async function loadBundle(id: string, fetchFn: Fetch): Promise<Bundle | null> {
  try {
    const b = (await readExample(`${id}.json`, fetchFn)) as Bundle;
    return b && Array.isArray(b.sentences) ? b : null;
  } catch {
    return null;
  }
}

export async function exampleIds(): Promise<string[]> {
  return ((await loadIndex(fetch)) ?? []).map((e) => e.id);
}
