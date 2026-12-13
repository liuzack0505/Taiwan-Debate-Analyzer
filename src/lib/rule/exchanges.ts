import { speakingOrder } from './turns.ts';
import type { SpeakerId } from '#lib/definition/type/speaker.ts';
import type { Point, ReplyLink, Sentence, UnitLink } from '#lib/definition/type/unit.ts';

export type SectionKind = 'statement' | 'question' | 'cross';
export const SECTION_KINDS: SectionKind[] = ['statement', 'question', 'cross'];
/** from、to 都包含 */
export interface Section {
  from: number;
  to: number;
  kind: SectionKind;
}

const isCandidate = (id: SpeakerId) => /^c\d+$/.test(id);

export const defaultSections = (n: number): Section[] => (n ? [{ from: 0, to: n - 1, kind: 'statement' }] : []);

export function kindAt(sections: Section[] | null | undefined, cue: number): SectionKind | null {
  return sections?.find((s) => cue >= s.from && cue <= s.to)?.kind ?? null;
}

export const sectionAt = (sections: Section[] | null | undefined, cue: number): SectionKind =>
  kindAt(sections, cue) ?? 'statement';

export function sectionsFromTurns(turns: { from: number; to: number }[], kinds: (SectionKind | null)[]): Section[] {
  const out: Section[] = [];
  turns.forEach((t, k) => {
    const kind = kinds[k];
    if (!kind) return;
    const last = out.at(-1);
    if (last && last.kind === kind && last.to + 1 === t.from) last.to = t.to;
    else out.push({ from: t.from, to: t.to, kind });
  });
  return out;
}

export function fillKinds(
  turns: { from: number; to: number }[],
  sections: Section[] | null | undefined,
  hints: Map<number, SectionKind>,
): Section[] {
  return sectionsFromTurns(
    turns,
    turns.map((t) => kindAt(sections, t.from) ?? hints.get(t.from) ?? null),
  );
}

export function validateSections(x: unknown, n: number): Section[] {
  if (!Array.isArray(x)) throw new Error('sections 必須是陣列');
  let next = 0;
  return x.map((s: Section) => {
    if (!s || typeof s !== 'object' || !Number.isInteger(s.from) || !Number.isInteger(s.to))
      throw new Error('每一段要有 from 和 to');
    if (!SECTION_KINDS.includes(s.kind)) throw new Error(`未知的段落「${s.kind}」`);
    if (s.from < next || s.to < s.from || s.to >= n) throw new Error(`段落 ${s.from}–${s.to} 的位置不對`);
    next = s.to + 1;
    return { from: s.from, to: s.to, kind: s.kind };
  });
}

export interface ExchangeView {
  linkOf: (id: string) => UnitLink | undefined;
  parents: (id: string) => ReplyLink[];
  children: (id: string) => string[];
  setupOf: (id: string) => string | undefined;
  isQuestion: (id: string) => boolean;
  pointsAt: (id: string) => string[];
  repliesTo: (id: string) => string[];
  tracks: () => string[][];
}

type LinkUnit = Pick<Sentence, 'id' | 'speaker'>;

// 回應只能指到在它之前、別人說的單位；鋪陳只能指到同一位說話者、在它之後的單位；不對的連線不算。
// 所以連線不會繞圈：往上（被回應的話）一定在前面
export function exchangeView(all: readonly LinkUnit[], links: ReadonlyMap<string, UnitLink>): ExchangeView {
  const kept = all.filter((u) => u.speaker !== 'trimmed');
  const pos = new Map(kept.map((u, i) => [u.id, i]));
  const speakerOf = new Map(kept.map((u) => [u.id, u.speaker]));
  const byTime = (a: string, b: string) => pos.get(a)! - pos.get(b)!;
  const linkOf = (id: string) => (pos.has(id) ? links.get(id) : undefined);
  const up = new Map<string, ReplyLink[]>();
  const down = new Map<string, string[]>();
  const setup = new Map<string, string>();
  for (const u of kept) {
    const l = links.get(u.id);
    if (!l) continue;
    const seen = new Map<string, ReplyLink>();
    for (const r of l.replies ?? []) {
      if (!pos.has(r.unit) || pos.get(r.unit)! >= pos.get(u.id)! || speakerOf.get(r.unit) === u.speaker) continue;
      const had = seen.get(r.unit);
      if (had) had.spans.push(...(r.spans ?? []));
      else seen.set(r.unit, { unit: r.unit, spans: [...(r.spans ?? [])] });
    }
    if (seen.size) up.set(u.id, [...seen.values()]);
    for (const t of seen.keys()) down.set(t, [...(down.get(t) ?? []), u.id]);
    if (l.setup && pos.has(l.setup) && pos.get(l.setup)! > pos.get(u.id)! && speakerOf.get(l.setup) === u.speaker)
      setup.set(u.id, l.setup);
  }
  const parents = (id: string) => up.get(id) ?? [];
  const children = (id: string) => down.get(id) ?? [];
  const isQuestion = (id: string) => linkOf(id)?.asks === true;
  const repliesTo = (id: string): string[] => {
    const out = new Set<string>();
    const walk = (x: string) => {
      for (const c of children(x)) if (!out.has(c)) out.add(c), walk(c);
    };
    walk(id);
    return [...out].sort(byTime);
  };
  const { turnOf, speakers: turnSpeaker } = speakingOrder(kept);
  // 直接的回應：對著對方最近的那一輪（中間對方沒有再說過話）
  const isDirect = (child: string, parent: string): boolean => {
    const sp = speakerOf.get(parent);
    for (let k = turnOf.get(parent)! + 1; k < turnOf.get(child)!; k++) if (turnSpeaker[k] === sp) return false;
    return true;
  };
  // 一個單位把自己接進哪一條線：是鋪陳就跟著它鋪陳的單位（新的問題開新的線）；不然跟著它直接回應的單位；
  // 都沒有、自己又不是問題：是晚到的回應，跟著它回頭提的最後一個單位。問題只有回頭提的線：自己開一條線
  const homeMemo = new Map<string, string[]>();
  const homeOf = (id: string): string[] => {
    const had = homeMemo.get(id);
    if (had) return had;
    const s = setup.get(id);
    const ps = parents(id).map((p) => p.unit);
    const direct = ps.filter((p) => isDirect(id, p));
    const out = s ? [s] : direct.length ? direct : isQuestion(id) || !ps.length ? [] : [ps.sort(byTime).at(-1)!];
    homeMemo.set(id, out);
    return out;
  };
  let trackMemo: string[][] | null = null;
  const tracks = (): string[][] => {
    if (trackMemo) return trackMemo;
    const root = new Map<string, string>();
    const find = (x: string): string => {
      let r = x;
      while (root.get(r) !== r) r = root.get(r)!;
      root.set(x, r);
      return r;
    };
    const join = (a: string, b: string) => {
      for (const x of [a, b]) if (!root.has(x)) root.set(x, x);
      root.set(find(a), find(b));
    };
    // 一個單位只用「家」的線接進一條線（homeOf）：回頭提前面的話的線不把兩條線接在一起
    for (const u of kept) for (const t of homeOf(u.id)) join(u.id, t);
    for (const u of kept) if (isQuestion(u.id) && !root.has(u.id)) root.set(u.id, u.id);
    // 一組要有一個問題，或一條接在線裡的回應，才是討論線（只有鋪陳的一組不算）
    const real = new Set<string>();
    for (const u of kept)
      if (root.has(u.id) && (isQuestion(u.id) || homeOf(u.id).some((t) => t !== setup.get(u.id)))) real.add(find(u.id));
    // 回頭提的話不在任何一條線裡（例如申論時的一段話，後來才被對方拿出來講）：它和它的鋪陳接進第一個回頭提它的單位的那條線
    for (const u of kept) {
      if (!root.has(u.id) || !real.has(find(u.id))) continue;
      for (const p of parents(u.id)) {
        if (root.has(p.unit) && real.has(find(p.unit))) continue;
        join(p.unit, u.id);
        real.add(find(u.id));
      }
    }
    const groups = new Map<string, string[]>();
    for (const u of kept)
      if (root.has(u.id) && real.has(find(u.id))) groups.set(find(u.id), [...(groups.get(find(u.id)) ?? []), u.id]);
    trackMemo = [...groups.values()];
    return trackMemo;
  };
  return {
    linkOf,
    parents,
    children,
    setupOf: (id) => setup.get(id),
    isQuestion,
    pointsAt: (id) => parents(id).map((p) => p.unit),
    repliesTo,
    tracks,
  };
}

/** from 在上面（被回應的單位，或鋪陳），to 在下面（回應的單位，或被鋪陳的單位） */
export interface GraphEdge {
  from: string;
  to: string;
  kind: 'reply' | 'setup';
  spans: [number, number][];
  via?: boolean;
}
export interface Chain {
  id: string;
  ids: string[];
  edges: GraphEdge[];
  layer: Record<string, number>;
  parent: Record<string, string>;
  refs: TrackRef[];
}
export interface TrackRef {
  unit: string;
  other: string;
  point: string;
  back: boolean;
}
export interface PointChain extends Chain {
  title: string;
}

export function pointsOf(points: readonly Point[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of points) for (const u of p.units) out.set(u, [...(out.get(u) ?? []), p.id]);
  return out;
}

export function pointChains(points: readonly Point[], view: Pick<ExchangeView, 'parents' | 'setupOf'>): PointChain[] {
  // 一個單位可以在幾個討論點裡：跳過去時到第一個有它的討論點
  const home = new Map<string, string>();
  for (const p of points) for (const u of p.units) if (!home.has(u)) home.set(u, p.id);
  const below = new Map<string, string[]>();
  for (const u of home.keys())
    for (const r of view.parents(u)) if (home.has(r.unit)) below.set(r.unit, [...(below.get(r.unit) ?? []), u]);
  return points.map((p) => {
    const at = new Map(p.units.map((u, i) => [u, i]));
    const edges: GraphEdge[] = [];
    const leads = new Map<string, string[]>();
    for (const u of p.units) {
      const ps = view.parents(u);
      for (const r of ps) if (at.has(r.unit)) edges.push({ from: r.unit, to: u, kind: 'reply', spans: r.spans });
      // 它回應的單位都不在這個討論點：接到往上最近的、在這個討論點裡的單位（中間的話談的是別的事），圖才不會斷開
      if (ps.length && !ps.some((r) => at.has(r.unit))) {
        const seen = new Set<string>();
        let level = ps.map((r) => r.unit);
        let hit: string[] = [];
        while (level.length && !hit.length) {
          for (const x of level) seen.add(x);
          level = [...new Set(level.flatMap((x) => view.parents(x).map((r) => r.unit)))].filter((x) => !seen.has(x));
          hit = level.filter((x) => at.has(x));
        }
        for (const x of hit) edges.push({ from: x, to: u, kind: 'reply', spans: [], via: true });
      }
      const t = view.setupOf(u);
      if (t && at.has(t)) leads.set(t, [...(leads.get(t) ?? []), u]);
    }
    for (const [t, list] of leads)
      list.forEach((u, k) => edges.push({ from: u, to: list[k + 1] ?? t, kind: 'setup', spans: [] }));
    const above = new Map<string, string[]>();
    for (const e of edges) above.set(e.to, [...(above.get(e.to) ?? []), e.from]);
    const layer: Record<string, number> = {};
    const depth = (u: string, path: Set<string>): number => {
      if (layer[u] !== undefined) return layer[u];
      if (path.has(u)) return 0;
      path.add(u);
      const d = Math.max(-1, ...(above.get(u) ?? []).map((x) => depth(x, path))) + 1;
      path.delete(u);
      return (layer[u] = d);
    };
    for (const u of p.units) depth(u, new Set());
    const parent: Record<string, string> = {};
    for (const e of edges) parent[e.to] ??= e.from;
    const refs = p.units.flatMap((u) => [
      ...view
        .parents(u)
        .filter((r) => home.has(r.unit) && !at.has(r.unit))
        .map((r) => ({ unit: u, other: r.unit, point: home.get(r.unit)!, back: true })),
      ...(below.get(u) ?? [])
        .filter((c) => !at.has(c))
        .map((c) => ({ unit: u, other: c, point: home.get(c)!, back: false })),
    ]);
    return { id: p.id, title: p.title, ids: [...p.units], edges, layer, parent, refs };
  });
}
