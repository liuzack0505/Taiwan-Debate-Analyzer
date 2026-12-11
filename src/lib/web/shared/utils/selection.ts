// 選擇的規則（純函式）：一個圈的上一個／下一個、索引夾在範圍裡、主張的鍵、單位在哪些討論點、矩陣選哪一格。
// 統計、探索頁的面板和控制器都用這一支，同一條規則只有一份。統計和探索頁故意不一樣的地方是選項（ends）
import type { PointChain } from '#lib/rule/exchanges.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';

/** 一個圈裡的位置：最後一個的下一個是第一個；沒有東西是 0 */
export const wrap = (i: number, n: number): number => (n > 0 ? ((i % n) + n) % n : 0);

/** 夾在 [0, n-1] 裡（東西變少時，選到的位置不超出） */
export const clampIndex = (i: number, n: number): number => Math.min(i, Math.max(0, n - 1));

/** 上一個／下一個：'wrap' 是一個圈（探索頁），'stop' 停在兩端（統計的攻擊面板） */
export const stepIndex = (i: number, by: number, n: number, ends: 'wrap' | 'stop'): number =>
  ends === 'wrap' ? wrap(i + by, n) : Math.max(0, Math.min(n - 1, i + by));

/** 一個圈裡的下一個值（段落的種類、候選人）；current 不在裡面就從第一個算 */
export function cycle<T>(list: readonly T[], current: T, by: number): T {
  return list[wrap(Math.max(0, list.indexOf(current)) + by, list.length)];
}

/** 主張的鍵：候選人|方向|主張 */
export const ideaKey = (cand: string, dir: number, idea: number): string => `${cand}|${dir}|${idea}`;
export function parseIdeaKey(key: string): { cand: string; dir: number; idea: number } {
  const [cand, dir, idea] = key.split('|');
  return { cand, dir: Number(dir), idea: Number(idea) };
}

/** 一項主張的文字和依據的單位（has 給了就只留還在的單位）；找不到是 null */
export function ideaOf(
  summary: SummaryFile | null,
  key: string,
  has?: (id: string) => boolean,
): { text: string; ids: string[] } | null {
  const k = parseIdeaKey(key);
  const idea = summary?.candidates.find((c) => c.id === k.cand)?.directions[k.dir]?.ideas[k.idea];
  return idea ? { text: idea.text, ids: has ? idea.sentenceIds.filter(has) : [...idea.sentenceIds] } : null;
}

/** 單位 → 有它的討論點（依討論點的順序） */
export function pointsOfUnit(chains: readonly Pick<PointChain, 'id' | 'ids'>[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const c of chains) for (const id of c.ids) out.set(id, [...(out.get(id) ?? []), c.id]);
  return out;
}

/** 選了的討論點：有這個 id 就是它，不然是第一個；沒有討論點是 null */
export function currentPoint<T extends { id: string }>(chains: readonly T[], id: string): T | null {
  return chains.find((c) => c.id === id) ?? chains[0] ?? null;
}

/** 點了一個單位要看哪個討論點：現在選的有它就留著，不然是第一個有它的；不在任何討論點是 null */
export function pointForUnit(
  pointsOf: ReadonlyMap<string, string[]>,
  current: string | null,
  unit: string,
): string | null {
  const ps = pointsOf.get(unit);
  if (!ps?.length) return null;
  return current && ps.includes(current) ? current : ps[0];
}

/** 統計的矩陣選哪一格：選了的那一格還有攻擊就是它，不然是第一個有攻擊的格子（沒有就是 null） */
export function cellOrFirst<C>(picked: C | null, count: (c: C) => number, first: C | null): C | null {
  return picked && count(picked) ? picked : first;
}
