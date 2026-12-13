import type { Load } from '@sveltejs/kit';
import { exampleIds, loadBundle } from '../../../../lib/data.ts';

async function ids() {
  return (await exampleIds()).map((id) => ({ id }));
}
export { ids as entries };
export const load: Load = async ({ params, fetch }) => {
  const id = params.id as string;
  return { id, bundle: await loadBundle(id, fetch) };
};
