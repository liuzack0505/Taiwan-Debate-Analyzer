import type { Load } from '@sveltejs/kit';
import { exampleIds, homeOf, loadBundle, loadCollections, loadIndex } from '../../../lib/data.ts';

// 預先產生每一筆發佈的分析（建置時讀 examples/index.json）
async function ids() {
  return (await exampleIds()).map((id) => ({ id }));
}
export { ids as entries };
export const load: Load = async ({ params, fetch }) => {
  const id = params.id as string;
  const [bundle, index, collections] = await Promise.all([
    loadBundle(id, fetch),
    loadIndex(fetch),
    loadCollections(fetch),
  ]);
  return {
    id,
    bundle,
    publishedAt: index?.find((e) => e.id === id)?.publishedAt ?? null,
    home: homeOf(collections, id),
  };
};
