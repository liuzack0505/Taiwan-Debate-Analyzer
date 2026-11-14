// 提問與交叉詰問：段落（申論、提問、交叉詰問）、一個問題的「回答範圍」、回應鏈。
// 純函式，網頁、伺服器和公開網站共用，三邊算出一樣的結果。
import type { Point, Sentence, SpeakerId } from './types.ts';
import type { LabelEdit, LabelEdits } from './label-edits.ts';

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

// 兩份段落一不一樣（依序比 from、to、種類；null、沒有和空的都是「沒有段落」）：
// 分析存著回應那幾個階段用的段落，和現在的不一樣，回應的結果就過時了
export function sameSections(a: Section[] | null | undefined, b: Section[] | null | undefined): boolean {
  const key = (x: Section[] | null | undefined) => JSON.stringify((x ?? []).map((s) => [s.from, s.to, s.kind]));
  return key(a) === key(b);
}

// ---- 回應鏈 ----

export interface Chain {
  /** 鏈的編號：討論點的編號（p3）；buildChains 做的鏈是最前面那個單位的編號 */
  id: string;
  /** 依時間排的單位編號 */
  ids: string[];
  /** 單位 → 它回應的單位（鏈裡的第一個沒有） */
  parent: Record<string, string>;
}

// 依「回應哪一個單位」做成鏈：每個單位最多一個上層，所以每條鏈是一棵樹（可以分岔）。只有一個單位的不算鏈
export function buildChains(units: Pick<Sentence, 'id' | 'idx'>[], parentOf: (id: string) => string | null | undefined): { chains: Chain[]; chainOf: Map<string, string> } {
  const idx = new Map(units.map((u) => [u.id, u.idx]));
  const rootOf = (id: string): string => {
    const seen = new Set<string>();
    let cur = id;
    for (;;) {
      const p = parentOf(cur);
      if (!p || !idx.has(p) || seen.has(p) || idx.get(p)! >= idx.get(cur)!) return cur; // 上層要在前面；環或不見的上層就停
      seen.add(cur);
      cur = p;
    }
  };
  const groups = new Map<string, string[]>();
  for (const u of units) {
    const r = rootOf(u.id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(u.id);
  }
  const chains: Chain[] = [];
  const chainOf = new Map<string, string>();
  for (const [root, ids] of groups) {
    if (ids.length < 2) continue;
    ids.sort((a, b) => idx.get(a)! - idx.get(b)!);
    const parent: Record<string, string> = {};
    for (const id of ids) if (id !== root) parent[id] = parentOf(id)!;
    chains.push({ id: root, ids, parent });
    for (const id of ids) chainOf.set(id, root);
  }
  chains.sort((a, b) => idx.get(a.id)! - idx.get(b.id)!);
  return { chains, chainOf };
}

// ---- 討論點 ----

/** 一個討論點當成一條鏈：有標題；parent 只留「上層也在這個討論點」的連結 */
export interface PointChain extends Chain {
  title: string;
}

const pointNo = (id: string) => Number(id.slice(1));
/** 討論點的編號依數字排（p2 在 p10 前面），不重複 */
export const sortPointIds = (ids: readonly string[]): string[] => [...new Set(ids)].sort((a, b) => pointNo(a) - pointNo(b));

/** 單位 → 它在哪些討論點（依討論點的順序） */
export function pointsOf(points: readonly Point[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of points) for (const u of p.units) out.set(u, [...(out.get(u) ?? []), p.id]);
  return out;
}

// 改過後的討論點：使用者改過的單位（edits[單位].points 是它全部的討論點）只在列出的討論點；標題用使用者改的。
// 單位依時間；單位都離開的討論點還在（第 4 步要能復原），用的地方自己挑兩個單位以上的
export function effPoints(points: readonly Point[], edits: LabelEdits | ReadonlyMap<string, LabelEdit> | null | undefined, units: readonly Pick<Sentence, 'id' | 'idx'>[]): Point[] {
  const idx = new Map(units.map((u) => [u.id, u.idx]));
  const sets = new Map(points.map((p) => [p.id, new Set(p.units.filter((u) => idx.has(u)))]));
  const entries: Iterable<[string, LabelEdit]> = !edits ? [] : edits instanceof Map ? edits : Object.entries(edits as LabelEdits);
  const titles = new Map<string, string>();
  for (const [key, e] of entries) {
    if (e.title !== undefined) titles.set(key, e.title);
    if (e.points === undefined || !idx.has(key)) continue;
    for (const s of sets.values()) s.delete(key);
    for (const pid of e.points) sets.get(pid)?.add(key);
  }
  return points.map((p) => ({ id: p.id, title: titles.get(p.id) ?? p.title, units: [...sets.get(p.id)!].sort((a, b) => idx.get(a)! - idx.get(b)!) }));
}

/** 每個討論點做成一條鏈（單位的順序照討論點裡的）：上層在同一個討論點、而且在前面才留著 */
export function pointChains(points: readonly Point[], parentOf: (id: string) => string | null | undefined): PointChain[] {
  return points.map((p) => {
    const at = new Map(p.units.map((u, i) => [u, i]));
    const parent: Record<string, string> = {};
    for (const u of p.units) {
      const par = parentOf(u);
      if (par && at.has(par) && at.get(par)! < at.get(u)!) parent[u] = par;
    }
    return { id: p.id, title: p.title, ids: [...p.units], parent };
  });
}

// ---- 一個問題的回答範圍 ----

/** 某位候選人對一個問題的回答：他在問題之後的第一輪發言（提問的人再問之前），加上他直接回應這個問題的單位 */
export interface ReplyWindow {
  question: string;
  candidate: string;
  units: string[];
}

// questions：要判斷的問題單位（通常是提問段和交叉詰問段裡的問題，以及有人直接回應的問題）
export function replyWindows(units: Pick<Sentence, 'id' | 'idx' | 'speaker'>[], questions: string[], candidates: string[], parentOf: (id: string) => string | null | undefined): ReplyWindow[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  const isQ = new Set(questions);
  const out: ReplyWindow[] = [];
  for (const qid of questions) {
    const q = byId.get(qid);
    if (!q) continue;
    for (const cid of candidates) {
      if (cid === q.speaker) continue; // 自己問的不算
      const win: string[] = [];
      let started = false;
      let askerDone = false; // 提問的人這一輪講完了（後面有別人開口）
      for (let i = q.idx + 1; i < units.length; i++) {
        const u = units[i];
        if (u.speaker === cid) {
          started = true;
          win.push(u.id);
          continue;
        }
        if (started) break; // 他的第一輪結束
        if (u.speaker !== q.speaker) {
          askerDone = true;
          continue;
        }
        // 提問的人在別人開口之後又開口：候選人提問時是任何發言；主持人和媒體提問人是「下一個問題」（中間的串場話不算）。
        // 同一輪裡接著問的幾個問題（或一個問題的幾個面向）共用同一個回答範圍
        if (askerDone && (isCandidate(q.speaker) || isQ.has(u.id))) break;
      }
      for (const u of units) if (u.speaker === cid && parentOf(u.id) === qid && !win.includes(u.id)) win.push(u.id);
      if (win.length) out.push({ question: qid, candidate: cid, units: win.sort((a, b) => byId.get(a)!.idx - byId.get(b)!.idx) });
    }
  }
  return out;
}

// ---- 回合和連結的種類（規則，讀的時候算：使用者改了上層、言語行為、類別或段落，種類跟著變） ----

/** 一輪發言：同一位講者連續的單位（略過的內容不算） */
export interface DebateTurn {
  speaker: string;
  ids: string[];
  /** 第一個單位所在的段落（沒分類算申論） */
  section: SectionKind;
  /** 回合（交叉詰問、媒體提問）；申論沒有 */
  round: number | null;
  /** 交叉詰問：回合裡的第幾輪（0 起） */
  pos: number | null;
  /** 提問的人的輪次：交叉詰問回合的第 1、3 輪 */
  asking: boolean;
}

type TurnUnit = Pick<Sentence, 'id' | 'speaker' | 'cue'>;

// 交叉詰問：候選人的輪次依序排成回合，同一位候選人連續兩輪、或一個回合滿四輪就是新的回合（提問、回答、追問、回答），
// 段落裡主持人的輪次不算。媒體提問：段落開始和主持人或媒體每一輪有提問的發言都開始新的回合。申論沒有回合
export function debateTurns(units: TurnUnit[], sections: Section[] | null | undefined, isQ: (id: string) => boolean): DebateTurn[] {
  const turns: DebateTurn[] = [];
  for (const u of units) {
    if (u.speaker === 'trimmed') continue;
    const last = turns.at(-1);
    if (last && last.speaker === u.speaker) last.ids.push(u.id);
    else turns.push({ speaker: u.speaker, ids: [u.id], section: sectionAt(sections, u.cue), round: null, pos: null, asking: false });
  }
  let round = -1;
  let pos = 0;
  let prev: string | null = null;
  let sec: SectionKind | null = null;
  for (const t of turns) {
    if (t.section !== sec) {
      sec = t.section;
      prev = null;
      pos = 0;
      if (sec === 'question') round++;
    }
    if (t.section === 'cross' && isCandidate(t.speaker)) {
      if (prev === null || t.speaker === prev || pos === 4) (pos = 0), round++;
      t.round = round;
      t.pos = pos;
      t.asking = pos === 0 || pos === 2;
      prev = t.speaker;
      pos++;
    } else if (t.section === 'question') {
      if (!isCandidate(t.speaker) && t.ids.some(isQ)) round++;
      t.round = round;
    }
  }
  return turns;
}

/** 連結的種類：回答、追問、反駁（回合以外的回應、評論都算反駁） */
export type LinkKind = 'answer' | 'follow_up' | 'rebut';
export const LINK_KINDS: LinkKind[] = ['answer', 'follow_up', 'rebut'];

/** 一個單位是不是問題：候選人看言語行為（使用者改過的優先），主持人和媒體看 Jev 判斷的作用 */
export function isQuestion(unit: Pick<Sentence, 'id' | 'speaker'>, speechActOf: (id: string) => string | undefined, hostActOf: (id: string) => string | undefined): boolean {
  return isCandidate(unit.speaker) ? speechActOf(unit.id) === 'question' : hostActOf(unit.id) === 'question';
}

/** 追問：提問的人回應「別人對自己問題的回答」的單位 */
export interface FollowUpTarget {
  unit: string;
  /** 提問的人的問題 */
  question: string;
  /** 被回應的回答單位（上層） */
  reply: string;
}

export interface ExchangeView {
  turns: DebateTurn[];
  /** 略過的內容拿掉、重新編號的單位（idx 是陣列位置，replyWindows 用） */
  units: { id: string; idx: number; speaker: string }[];
  /** 開始一個回答範圍的問題：交叉詰問提問輪次裡的問題，和主持人、媒體的問題（回答裡的反問不算） */
  openers: string[];
  isQ: (id: string) => boolean;
  /** 一個連結的種類（child → parent） */
  linkKind: (child: string, parent: string) => LinkKind;
  /** 這個單位連到上層的種類；沒有上層是 null */
  kindOf: (child: string) => LinkKind | null;
  /** 追問：提問的人的哪一個問題（上層在那個問題的回答範圍裡）；不是追問是 null */
  followUpQuestion: (child: string) => string | null;
  /** 要判斷「有沒有回答」的問題 */
  questionsToJudge: () => string[];
  /** 種類是追問的連結（第五階段要判斷的） */
  followUpTargets: () => FollowUpTarget[];
}

export interface ExchangeInput {
  speechActOf: (id: string) => string | undefined;
  hostActOf: (id: string) => string | undefined;
  /** 有效類別是攻擊（使用者改過的優先） */
  isAttack: (id: string) => boolean;
  parentOf: (id: string) => string | null | undefined;
}

export function exchangeView(all: TurnUnit[], sections: Section[] | null | undefined, { speechActOf, hostActOf, isAttack, parentOf }: ExchangeInput): ExchangeView {
  const kept = all.filter((u) => u.speaker !== 'trimmed');
  const byId = new Map(kept.map((u) => [u.id, u]));
  const isQ = (id: string) => {
    const u = byId.get(id);
    return Boolean(u && isQuestion(u, speechActOf, hostActOf));
  };
  const turns = debateTurns(kept, sections, isQ);
  const turnOf = new Map<string, DebateTurn>();
  for (const t of turns) for (const id of t.ids) turnOf.set(id, t);
  const units = kept.map((u, idx) => ({ id: u.id, idx, speaker: u.speaker }));
  const candidates = [...new Set(kept.map((u) => u.speaker).filter(isCandidate))];
  const openers = kept.filter((u) => isQ(u.id) && (!isCandidate(u.speaker) || turnOf.get(u.id)!.asking)).map((u) => u.id);
  // 回答範圍只從開始回答的問題算（不加上連到問題的單位，和量測一樣）；回答的單位 → 這些問題
  const windows = replyWindows(units, openers, candidates, () => null);
  const questionsOf = new Map<string, string[]>();
  for (const w of windows) for (const x of w.units) questionsOf.set(x, [...(questionsOf.get(x) ?? []), w.question]);
  const sameRound = (a: DebateTurn, b: DebateTurn) => a.round !== null && a.round === b.round;
  const fromAsker = (id: string) => turnOf.get(id)!.asking || (!isCandidate(turnOf.get(id)!.speaker) && isQ(id));
  const askedBy = (child: string, parent: string) => (questionsOf.get(parent) ?? []).find((q) => byId.get(q)!.speaker === byId.get(child)!.speaker) ?? null;
  const linkKind = (child: string, parent: string): LinkKind => {
    const c = turnOf.get(child);
    const p = turnOf.get(parent);
    if (!c || !p || !sameRound(c, p)) return 'rebut';
    if (fromAsker(parent) && !c.asking && (isQ(parent) || isAttack(parent))) return 'answer';
    if (c.asking && askedBy(child, parent)) return 'follow_up';
    return 'rebut';
  };
  const kindOf = (child: string) => {
    const p = parentOf(child);
    return p ? linkKind(child, p) : null;
  };
  const followUpQuestion = (child: string) => {
    const p = parentOf(child);
    return p && kindOf(child) === 'follow_up' ? askedBy(child, p) : null;
  };
  return {
    turns,
    units,
    openers,
    isQ,
    linkKind,
    kindOf,
    followUpQuestion,
    // 開始回答範圍的問題，加上申論（或沒分類）裡有別人回應的問題
    questionsToJudge() {
      const replied = new Set<string>();
      for (const u of kept) {
        const p = parentOf(u.id);
        if (p && byId.get(p) && byId.get(p)!.speaker !== u.speaker) replied.add(p);
      }
      const open = new Set(openers);
      return kept.filter((u) => open.has(u.id) || (isQ(u.id) && turnOf.get(u.id)!.section === 'statement' && replied.has(u.id))).map((u) => u.id);
    },
    followUpTargets() {
      const out: FollowUpTarget[] = [];
      for (const u of kept) {
        const q = followUpQuestion(u.id);
        if (q) out.push({ unit: u.id, question: q, reply: parentOf(u.id)! });
      }
      return out;
    },
  };
}

/** 判斷的鍵：「問題單位:候選人」 */
export const judgmentKey = (question: string, candidate: string) => `${question}:${candidate}`;
