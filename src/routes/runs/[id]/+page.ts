import { error } from '@sveltejs/kit';
import type { SavedRun } from '#lib/shared/saved-run.ts';
import type { PageLoad } from './$types';

// 這一筆的完整資料（紀錄、逐字稿、講者、分析）。之後的靜態網站可以改成在建置時讀發布的檔案
export const load: PageLoad = async ({ params, fetch }) => {
  const res = await fetch(`/api/runs/${params.id}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) error(res.status === 400 ? 400 : 404, res.status === 400 ? '分析編號的格式不對' : '找不到這筆分析');
  return { id: params.id, full: body as SavedRun };
};
