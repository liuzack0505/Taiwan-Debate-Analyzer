// 段落（申論、提問、交叉詰問）和回應的連線：每個單位對著先前的哪些話說、有沒有要對方回答、在為哪個單位鋪陳。
// 分析只存每個單位的連線（links）；討論線、要判斷的問題、判斷的依據、圖都在讀的時候從連線算，
// 所以它們不會互相對不上。純函式，網頁、伺服器和公開網站共用，三邊算出一樣的結果。
// 段落只用在標題和依段落的統計，不決定分析裡的任何事。
import type { Point, ReplyLink, Sentence, SpeakerId, UnitLink } from './types.ts';

export type SectionKind = 'statement' | 'question' | 'cross';
export const SECTION_KINDS: SectionKind[] = ['statement', 'question', 'cross'];
/** 一段：連續的 cue（from、to 都包含），一種段落 */
export interface Section {
  from: number;
  to: number;
  kind: SectionKind;
}

const isCandidate = (id: SpeakerId) => /^c\d+$/.test(id);

// 段落由使用者一輪一輪分類，程式不猜：存的段落可以留空，沒分類的地方在分析裡當成申論。

/** 沒有存段落時：整份是一段申論 */
export const defaultSections = (n: number): Section[] => (n ? [{ from: 0, to: n - 1, kind: 'statement' }] : []);

/** 使用者給這個 cue 的段落；沒分類是 null */
export function kindAt(sections: Section[] | null | undefined, cue: number): SectionKind | null {
  return sections?.find((s) => cue >= s.from && cue <= s.to)?.kind ?? null;
}

/** 分析用的段落：沒分類的當成申論 */
export const sectionAt = (sections: Section[] | null | undefined, cue: number): SectionKind => kindAt(sections, cue) ?? 'statement';

// 每一輪發言的種類（null 是沒分類）做成要存的段落：相鄰、同一種的發言併成一段，沒分類的不存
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

// 每一輪的種類：存著的段落裡那一輪開頭的種類；hints（講者模型建議的種類，輪次開頭的 cue → 種類）只補還沒有種類的輪次
export function fillKinds(turns: { from: number; to: number }[], sections: Section[] | null | undefined, hints: Map<number, SectionKind>): Section[] {
  return sectionsFromTurns(turns, turns.map((t) => kindAt(sections, t.from) ?? hints.get(t.from) ?? null));
}

// 檢查使用者存的段落：依序、不重疊、在逐字稿裡、種類已知；中間可以留空（沒分類）。回傳整理過的；不對就丟出原因
export function validateSections(x: unknown, n: number): Section[] {
  if (!Array.isArray(x)) throw new Error('sections 必須是陣列');
  let next = 0;
  return x.map((s: Section) => {
    if (!s || typeof s !== 'object' || !Number.isInteger(s.from) || !Number.isInteger(s.to)) throw new Error('每一段要有 from 和 to');
    if (!SECTION_KINDS.includes(s.kind)) throw new Error(`未知的段落「${s.kind}」`);
    if (s.from < next || s.to < s.from || s.to >= n) throw new Error(`段落 ${s.from}–${s.to} 的位置不對`);
    next = s.to + 1;
    return { from: s.from, to: s.to, kind: s.kind };
  });
}

// ---- 回應的連線 ----

/** 判斷「有沒有回答」的依據：一個問題、一位候選人，和他在這個問題下面回應的單位（依時間） */
export interface Evidence {
  question: string;
  candidate: string;
  units: string[];
}

/** 要判斷種類的反應：候選人對一個回應的反應，那個回應在回應的話（question），和被反應的單位 */
export interface ReactionTarget {
  unit: string;
  exchange: string;
  reply: string[];
}

export interface ExchangeView {
  linkOf: (id: string) => UnitLink | undefined;
  /** 這個單位對著哪些單位說（存在、在它之前、別人說的），和被回應的那幾句 */
  parents: (id: string) => ReplyLink[];
  /** 直接回應這個單位的單位，依時間 */
  children: (id: string) => string[];
  /** 這個單位在為哪個單位鋪陳（同一位說話者、在它之後） */
  setupOf: (id: string) => string | undefined;
  /** 有對象的單位是哪一種：反應（對著的話都是別人的回應、不是問題）或回應；沒有對象是 null。只給判斷用，畫面不顯示 */
  replyKind: (id: string) => 'response' | 'reaction' | null;
  /** 要對方回答 */
  isQuestion: (id: string) => boolean;
  /** 這個單位直接指到的單位（parents 的單位編號） */
  pointsAt: (id: string) => string[];
  /** 這個單位下面全部的單位（回應它的、回應那些回應的…），依時間 */
  repliesTo: (id: string) => string[];
  /** child 回應 parent 時，它在回答的問題：parent 自己，或 parent 上面最近的一個別人問的問題 */
  questionFor: (child: string, parent: string) => string | undefined;
  /** 討論線：一個問題或攻擊，和一路接著它談下去的單位（依時間）；至少有一條回應的連線，或有一個問題。依第一個單位的時間。
   * 回頭提更早的話的連線（對方後來又說過話）不把兩條線接在一起：新的問題和它的鋪陳開新的線，圖上用「回頭提」的標記連過去 */
  tracks: () => string[][];
  evidence: () => Evidence[];
  reactions: () => ReactionTarget[];
}

type LinkUnit = Pick<Sentence, 'id' | 'speaker'>;

// 從連線算。回應只能指到在它之前、別人說的單位；鋪陳只能指到同一位說話者、在它之後的單位；不對的連線不算。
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
    if (l.setup && pos.has(l.setup) && pos.get(l.setup)! > pos.get(u.id)! && speakerOf.get(l.setup) === u.speaker) setup.set(u.id, l.setup);
  }
  const parents = (id: string) => up.get(id) ?? [];
  const children = (id: string) => down.get(id) ?? [];
  const isQuestion = (id: string) => linkOf(id)?.asks === true;
  const replyKind = (id: string): 'response' | 'reaction' | null => {
    const ps = parents(id);
    if (!ps.length) return null;
    // 反應：對著的話都是別人的回應（不是問題）；其他有對象的是回應
    return ps.every((p) => parents(p.unit).length > 0 && !isQuestion(p.unit)) ? 'reaction' : 'response';
  };
  const repliesTo = (id: string): string[] => {
    const out = new Set<string>();
    const walk = (x: string) => {
      for (const c of children(x)) if (!out.has(c)) (out.add(c), walk(c));
    };
    walk(id);
    return [...out].sort(byTime);
  };
  const questionFor = (child: string, parent: string): string | undefined => {
    const who = speakerOf.get(child);
    const seen = new Set<string>();
    let level = [parent];
    while (level.length) {
      const hit = level.find((x) => isQuestion(x) && speakerOf.get(x) !== who);
      if (hit) return hit;
      for (const x of level) seen.add(x);
      level = [...new Set(level.flatMap((x) => parents(x).map((p) => p.unit)))].filter((x) => !seen.has(x)).sort(byTime).reverse();
    }
    return undefined;
  };
  // 輪次：同一個人連著說的單位是一輪
  const turnOf = new Map<string, number>();
  const turnSpeaker: string[] = [];
  for (const u of kept) {
    if (turnSpeaker.at(-1) !== u.speaker) turnSpeaker.push(u.speaker);
    turnOf.set(u.id, turnSpeaker.length - 1);
  }
  // 直接的回應：對著對方最近的那一輪（中間對方沒有再說過話）。不是的話是「回頭提」：對方後來又說過話，這個單位回去講更早的那一輪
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
    for (const u of kept) if (root.has(u.id) && (isQuestion(u.id) || homeOf(u.id).some((t) => t !== setup.get(u.id)))) real.add(find(u.id));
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
    for (const u of kept) if (root.has(u.id) && real.has(find(u.id))) groups.set(find(u.id), [...(groups.get(find(u.id)) ?? []), u.id]);
    trackMemo = [...groups.values()];
    return trackMemo;
  };
  return {
    linkOf,
    parents,
    children,
    setupOf: (id) => setup.get(id),
    replyKind,
    isQuestion,
    pointsAt: (id) => parents(id).map((p) => p.unit),
    repliesTo,
    questionFor,
    tracks,
    evidence() {
      const out: Evidence[] = [];
      for (const u of kept) {
        if (!isQuestion(u.id)) continue;
        const by = new Map<string, string[]>();
        for (const id of repliesTo(u.id)) {
          const sp = speakerOf.get(id)!;
          if (isCandidate(sp) && sp !== u.speaker && replyKind(id) === 'response') by.set(sp, [...(by.get(sp) ?? []), id]);
        }
        for (const [candidate, units] of by) out.push({ question: u.id, candidate, units });
      }
      return out;
    },
    reactions() {
      const out: ReactionTarget[] = [];
      for (const u of kept) {
        if (replyKind(u.id) !== 'reaction' || !isCandidate(u.speaker)) continue;
        const reply = parents(u.id).map((p) => p.unit);
        const above = parents(reply[0])[0]?.unit;
        if (above) out.push({ unit: u.id, exchange: above, reply });
      }
      return out;
    },
  };
}

/** 判斷的鍵：「問題單位:候選人」 */
export const judgmentKey = (question: string, candidate: string) => `${question}:${candidate}`;

// ---- 討論線 ----

/** 圖上的一條線：from 在上面（被回應的單位，或鋪陳），to 在下面（回應的單位，或被鋪陳的單位） */
export interface GraphEdge {
  from: string;
  to: string;
  kind: 'reply' | 'setup';
  /** 回應的線：from 的文字裡被回應的那幾句（空的是整個單位） */
  spans: [number, number][];
  /** 不是直接的回應：中間隔著不在這個討論點裡的話 */
  via?: boolean;
}
/** 一條討論線：單位（依時間）、圖上的線、每個單位在第幾層（最上層是 0，一個單位在它上面的單位的下一層） */
export interface Chain {
  /** 討論線的編號（p3） */
  id: string;
  ids: string[];
  edges: GraphEdge[];
  layer: Record<string, number>;
  /** 單位 → 樹狀清單裡它上面的單位（它的第一條線；最上層的沒有） */
  parent: Record<string, string>;
  /** 接到別條討論線的回應（回頭提）：unit 在這條線裡，other 在 point 那條線裡；back 是 unit 回應 other（other 在前面），不是的話是 other 後來回應 unit */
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

/** 單位 → 它在哪些討論點（談兩件事的單位在兩個討論點裡） */
export function pointsOf(points: readonly Point[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of points) for (const u of p.units) out.set(u, [...(out.get(u) ?? []), p.id]);
  return out;
}

// 每條討論線做成一張圖：回應的線從被回應的單位到回應的單位；同一個單位的幾個鋪陳依時間串成一串，最後一個接到那個單位
export function pointChains(points: readonly Point[], view: Pick<ExchangeView, 'parents' | 'setupOf'>): PointChain[] {
  // 一個單位可以在幾個討論點裡：跳過去時到第一個有它的討論點
  const home = new Map<string, string>();
  for (const p of points) for (const u of p.units) if (!home.has(u)) home.set(u, p.id);
  const below = new Map<string, string[]>();
  for (const u of home.keys()) for (const r of view.parents(u)) if (home.has(r.unit)) below.set(r.unit, [...(below.get(r.unit) ?? []), u]);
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
    for (const [t, list] of leads) list.forEach((u, k) => edges.push({ from: u, to: list[k + 1] ?? t, kind: 'setup', spans: [] }));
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
    const refs = p.units.flatMap((u) => [...view.parents(u).filter((r) => home.has(r.unit) && !at.has(r.unit)).map((r) => ({ unit: u, other: r.unit, point: home.get(r.unit)!, back: true })), ...(below.get(u) ?? []).filter((c) => !at.has(c)).map((c) => ({ unit: u, other: c, point: home.get(c)!, back: false }))]);
    return { id: p.id, title: p.title, ids: [...p.units], edges, layer, parent, refs };
  });
}
