import { href } from './paths.ts';
import type { Bundle } from '#lib/rule/publish.ts';
import { collectionOf, OTHER, OTHER_NAME, type Collection } from '#lib/rule/collections.ts';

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

export async function loadIndex(fetchFn: Fetch): Promise<IndexEntry[] | null> {
  try {
    const list = await readExample('index.json', fetchFn);
    return Array.isArray(list) ? (list as IndexEntry[]) : null;
  } catch {
    return import.meta.env.SSR ? [] : null; // 建置時沒有發佈過就是空的清單
  }
}

export async function loadCollections(fetchFn: Fetch): Promise<Collection[]> {
  try {
    const list = await readExample('collections.json', fetchFn);
    return Array.isArray(list) ? (list as Collection[]) : [];
  } catch {
    return [];
  }
}

export function homeOf(collections: Collection[], id: string): { id: string; name: string } | null {
  const c = collectionOf(collections, id);
  if (c) return { id: c.id, name: c.name };
  return collections.length ? { id: OTHER, name: OTHER_NAME } : null;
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
