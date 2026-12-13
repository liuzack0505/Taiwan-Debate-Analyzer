import type { Candidate } from '#lib/definition/type/speaker.ts';

export type Num = number | string | null | undefined;

export function validNumber(v: Num): number | null {
  const n = Number(v);
  return v !== '' && v != null && Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

export function nextNumber(used: Num[]): number | null {
  const taken = new Set(used.map(validNumber));
  for (let n = 1; n <= 99; n++) if (!taken.has(n)) return n;
  return null;
}

export function fillNumbers<T extends { number?: Num }>(rows: T[]): T[] {
  const used: Num[] = rows.map((r) => r.number);
  return rows.map((r) => {
    if (validNumber(r.number) !== null) return r;
    const n = nextNumber(used);
    used.push(n);
    return { ...r, number: n };
  });
}

export function moveCandidate<T extends { number?: Num }>(rows: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows;
  const filled = fillNumbers(rows);
  const numbers = filled.map((r) => Number(r.number)).sort((a, b) => a - b);
  const order = [...filled];
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  return order.map((r, i) => ({ ...r, number: numbers[i] })) as T[];
}

export function candidateLabels(
  candidates: Pick<Candidate, 'id' | 'name' | 'number'>[],
): (Candidate & { label: string })[] {
  return candidates.map((c, i) => {
    const name = String(c.name || '').trim();
    const num = c.number ?? null;
    return { id: c.id, number: num, name, label: num ? `${num}號${name ? ` ${name}` : ''}` : name || `候選人${i + 1}` };
  });
}

export const ROLE_NAME: Readonly<Record<string, string>> = { mod: '主持人', other: '媒體提問人', trimmed: '略過內容' };

export const speakerName =
  (cands: { id: string; label: string }[]) =>
  (id: string): string =>
    ROLE_NAME[id] ?? cands.find((c) => c.id === id)?.label ?? '未知';
