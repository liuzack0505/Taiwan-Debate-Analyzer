import { error } from '@sveltejs/kit';
import type { SavedRun } from '#lib/rule/saved-run.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
  const res = await fetch(`/api/runs/${params.id}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) error(res.status === 400 ? 400 : 404, res.status === 400 ? '分析編號的格式不對' : '找不到這筆分析');
  return { id: params.id, full: body as SavedRun };
};
