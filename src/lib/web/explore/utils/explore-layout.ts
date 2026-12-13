import { kindAt, type Section, type SectionKind } from '#lib/rule/exchanges.ts';
import type { Sentence } from '#lib/definition/type/unit.ts';
import { clamp, type Rect, type Size } from '../../shared/utils/camera.ts';

export interface Paragraph {
  id: string;
  speaker: string;
  start: number;
  units: Sentence[];
  heading?: SectionKind;
}

export function paragraphs(units: Sentence[], sections: Section[] | null | undefined): Paragraph[] {
  const out: Paragraph[] = [];
  let lastKind: SectionKind | null = null;
  for (const u of units) {
    const kind = sections?.length ? kindAt(sections, u.cue) : null;
    const newSection = kind !== null && kind !== lastKind;
    const prev = out[out.length - 1];
    if (prev && prev.speaker === u.speaker && !newSection) prev.units.push(u);
    else
      out.push({ id: u.id, speaker: u.speaker, start: u.start, units: [u], ...(newSection ? { heading: kind! } : {}) });
    if (kind !== null) lastKind = kind;
  }
  return out;
}

/** units 依時間排好 */
export function unitAt<T extends { start: number }>(units: readonly T[], t: number): T | null {
  let lo = 0;
  let hi = units.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (units[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? null : units[found];
}

export function edgePath(
  x0: number,
  y1: number,
  y2: number,
  maxBend = 178,
): { d: string; mid: { x: number; y: number } } {
  const bend = Math.min(maxBend, 28 + Math.min(150, Math.abs(y1 - y2) * 0.12));
  return {
    d: `M ${x0} ${y1} C ${x0 - bend} ${y1}, ${x0 - bend} ${y2}, ${x0} ${y2}`,
    mid: { x: x0 - bend * 0.75, y: (y1 + y2) / 2 },
  };
}

export function placeCard(
  at: { x: number; y: number },
  size: Size,
  vp: Size,
  { gap = 18, margin = 8, avoid = [] }: { gap?: number; margin?: number; avoid?: readonly Rect[] } = {},
): { left: number; top: number } {
  const tries = [
    { left: at.x + gap, top: at.y + gap },
    { left: at.x + gap, top: at.y - gap - size.h },
    { left: at.x - gap - size.w, top: at.y + gap },
    { left: at.x - gap - size.w, top: at.y - gap - size.h },
  ];
  const into = (v: number, len: number, max: number) =>
    len + 2 * margin >= max ? margin : clamp(v, margin, max - len - margin);
  const overlap = (a: Rect, b: Rect) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  let best: { left: number; top: number } = { left: margin, top: margin };
  let bestScore = Infinity;
  for (const t of tries) {
    const p = { left: into(t.left, size.w, vp.w), top: into(t.top, size.h, vp.h) };
    const box = { x: p.left, y: p.top, w: size.w, h: size.h };
    const covered = avoid.reduce((n, r) => n + overlap(box, r), 0);
    const score = covered * 1000 + Math.abs(p.left - t.left) + Math.abs(p.top - t.top);
    if (score < bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}
