import type { Load } from '@sveltejs/kit';
import { loadCollections, loadIndex } from '../lib/data.ts';

export const load: Load = async ({ fetch }) => {
  const [index, collections] = await Promise.all([loadIndex(fetch), loadCollections(fetch)]);
  return { index, collections };
};
