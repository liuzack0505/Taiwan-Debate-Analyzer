export const preview = (text: string, n = 20): string => {
  const t = text.replace(/\s+/g, ' ').trim();
  return [...t].length > n ? `${[...t].slice(0, n).join('')}…` : t;
};

export function markSpans(
  text: string,
  spans: readonly (readonly [number, number])[],
): { text: string; on: boolean }[] {
  const sorted = spans
    .map(([a, b]) => [Math.max(0, a), Math.min(text.length, b)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((p, q) => p[0] - q[0]);
  const merged: [number, number][] = [];
  for (const s of sorted) {
    const last = merged.at(-1);
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  const out: { text: string; on: boolean }[] = [];
  let cur = 0;
  for (const [a, b] of merged) {
    if (a > cur) out.push({ text: text.slice(cur, a), on: false });
    out.push({ text: text.slice(a, b), on: true });
    cur = b;
  }
  if (cur < text.length || !out.length) out.push({ text: text.slice(cur), on: false });
  return out;
}
