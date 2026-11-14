import type { Load } from '@sveltejs/kit';
import { exampleIds, loadBundle } from '../../../../lib/data.ts';

// 每一筆發佈的分析也預先產生它的探索頁
async function ids() {
  return (await exampleIds()).map((id) => ({ id }));
}
export { ids as entries };
export const load: Load = async ({ params, fetch }) => {
  const id = params.id as string;
  return { id, bundle: await loadBundle(id, fetch) };
};
