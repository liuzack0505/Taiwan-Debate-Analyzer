// 提問與交叉詰問：段落（申論、提問、交叉詰問）、一個問題的「回答範圍」、回應鏈。
// 純函式，網頁、伺服器和公開網站共用，三邊算出一樣的結果。
import type { Sentence, SpeakerId } from './types.ts';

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

/** 段落清單的一行：一輪發言，或使用者從中間分開的一部分；split 是「從使用者的分開點開始」（可以併回去） */
export type SectionRow<T> = T & { from: number; to: number; split: boolean };

// 段落清單的每一行：每一輪發言在使用者的分開點（breaks）切開；存著的段落邊界落在一輪中間時也切開，才不會丟掉
export function sectionRows<T extends { from: number; to: number }>(turns: T[], breaks: number[], sections: Section[] | null | undefined): SectionRow<T>[] {
  const user = new Set(breaks);
  const cuts = new Set([...breaks, ...(sections ?? []).flatMap((s) => [s.from, s.to + 1])]);
  const out: SectionRow<T>[] = [];
  for (const t of turns) {
    const at = [...cuts].filter((c) => c > t.from && c <= t.to).sort((a, b) => a - b);
    [t.from, ...at].forEach((from, k) => out.push({ ...t, from, to: k < at.length ? at[k] - 1 : t.to, split: k > 0 && user.has(from) }));
  }
  return out;
}

// 檢查使用者存的分開點：在逐字稿裡、不是第一個 cue；回傳排好、不重複的
export function validateBreaks(x: unknown, n: number): number[] {
  if (!Array.isArray(x) || !x.every((c) => Number.isInteger(c) && c > 0 && c < n)) throw new Error('breaks 要是逐字稿裡的 cue 編號');
  return [...new Set(x as number[])].sort((a, b) => a - b);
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

// ---- 回應鏈 ----

export interface Chain {
  /** 鏈的編號：最前面那個單位的編號 */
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

/** 追問：提問的人回應「別人對自己問題的回答」的單位 */
export interface FollowUpTarget {
  unit: string;
  question: string;
  reply: string;
}

export function followUpTargets(units: Pick<Sentence, 'id' | 'speaker'>[], windows: ReplyWindow[], parentOf: (id: string) => string | null | undefined): FollowUpTarget[] {
  const speakerOf = new Map(units.map((u) => [u.id, u.speaker]));
  const inWindow = new Map<string, string>(); // 回答的單位 → 問題
  for (const w of windows) for (const id of w.units) if (!inWindow.has(id)) inWindow.set(id, w.question);
  const out: FollowUpTarget[] = [];
  for (const u of units) {
    const p = parentOf(u.id);
    const q = p ? inWindow.get(p) : undefined;
    if (p && q && speakerOf.get(q) === u.speaker) out.push({ unit: u.id, question: q, reply: p });
  }
  return out;
}

/** 主持人和媒體提問人的單位沒有分類：有問號或「請問」就當成問題 */
export const hostAsks = (text: string) => /[？?]|請問/.test(text);

/** 一個單位是不是問題：候選人看分類的言語行為（使用者改過的優先），其他人看文字 */
export function isQuestion(unit: Pick<Sentence, 'id' | 'speaker' | 'text'>, speechActOf: (id: string) => string | undefined): boolean {
  return isCandidate(unit.speaker) ? speechActOf(unit.id) === 'question' : hostAsks(unit.text);
}

// 要判斷「有沒有回答」的問題：提問段和交叉詰問段裡的問題，以及有人直接回應的問題（申論裡的反問通常不用回答）
export function questionsToJudge(units: Pick<Sentence, 'id' | 'speaker' | 'text' | 'cue'>[], sections: Section[] | null | undefined, speechActOf: (id: string) => string | undefined, parentOf: (id: string) => string | null | undefined): string[] {
  const answered = new Set<string>();
  for (const u of units) {
    const p = parentOf(u.id);
    if (p) answered.add(p);
  }
  return units.filter((u) => isQuestion(u, speechActOf) && (sectionAt(sections, u.cue) !== 'statement' || answered.has(u.id))).map((u) => u.id);
}

/** 判斷的鍵：「問題單位:候選人」 */
export const judgmentKey = (question: string, candidate: string) => `${question}:${candidate}`;
