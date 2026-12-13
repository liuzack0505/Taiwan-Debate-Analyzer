import type { PointChain } from '#lib/rule/exchanges.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';

export const wrap = (i: number, n: number): number => (n > 0 ? ((i % n) + n) % n : 0);

export const clampIndex = (i: number, n: number): number => Math.min(i, Math.max(0, n - 1));

export const stepIndex = (i: number, by: number, n: number, ends: 'wrap' | 'stop'): number =>
  ends === 'wrap' ? wrap(i + by, n) : Math.max(0, Math.min(n - 1, i + by));

export function cycle<T>(list: readonly T[], current: T, by: number): T {
  return list[wrap(Math.max(0, list.indexOf(current)) + by, list.length)];
}

export const ideaKey = (cand: string, dir: number, idea: number): string => `${cand}|${dir}|${idea}`;
export function parseIdeaKey(key: string): { cand: string; dir: number; idea: number } {
  const [cand, dir, idea] = key.split('|');
  return { cand, dir: Number(dir), idea: Number(idea) };
}

export function ideaOf(
  summary: SummaryFile | null,
  key: string,
  has?: (id: string) => boolean,
): { text: string; ids: string[] } | null {
  const k = parseIdeaKey(key);
  const idea = summary?.candidates.find((c) => c.id === k.cand)?.directions[k.dir]?.ideas[k.idea];
  return idea ? { text: idea.text, ids: has ? idea.sentenceIds.filter(has) : [...idea.sentenceIds] } : null;
}

export function pointsOfUnit(chains: readonly Pick<PointChain, 'id' | 'ids'>[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const c of chains) for (const id of c.ids) out.set(id, [...(out.get(id) ?? []), c.id]);
  return out;
}

export function currentPoint<T extends { id: string }>(chains: readonly T[], id: string): T | null {
  return chains.find((c) => c.id === id) ?? chains[0] ?? null;
}

export function pointForUnit(
  pointsOf: ReadonlyMap<string, string[]>,
  current: string | null,
  unit: string,
): string | null {
  const ps = pointsOf.get(unit);
  if (!ps?.length) return null;
  return current && ps.includes(current) ? current : ps[0];
}

export function cellOrFirst<C>(picked: C | null, count: (c: C) => number, first: C | null): C | null {
  return picked && count(picked) ? picked : first;
}
