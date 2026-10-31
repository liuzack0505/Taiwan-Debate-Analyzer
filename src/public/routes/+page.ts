import type { Load } from '@sveltejs/kit';
import { loadIndex } from '../lib/data.ts';

export const load: Load = async ({ fetch }) => ({ index: await loadIndex(fetch) });
