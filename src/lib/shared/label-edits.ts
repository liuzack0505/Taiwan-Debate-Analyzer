// 使用者在逐句清單改的細節（主題、攻擊對象、防禦方式、言語行為），以及提問與交叉詰問的部分（回應哪一個單位、追問的反應、
// 問題被某位候選人回答了多少）。類別另外存在 overrides。
// 模型原本的判斷不動：這裡只放「和模型不一樣」的欄位；伺服器、網頁和發佈都用 withEdits 等函式取得改過後的值。
// 單位的修正用單位編號（s12），問題對某位候選人的判斷用「問題:候選人」（s12:c1），討論點的標題用討論點編號（p3）
import type { Label } from './types.ts';

export interface LabelEdit {
  topic?: string;
  target?: string;
  defenseType?: string;
  speechAct?: string;
  /** 回應的單位編號；'none' 是不回應任何單位 */
  repliesTo?: string;
  followUp?: string;
  /** 這個單位全部的討論點（依編號；[] 是不在任何討論點）。主持人和媒體的問題也可以有 */
  points?: string[];
  /** 只在「問題:候選人」的鍵 */
  answered?: string;
  nonReply?: string;
  /** 只在討論點的鍵（p3）：使用者改的標題 */
  title?: string;
}
export type LabelEdits = Record<string, LabelEdit>;

export const TOPIC_OPTIONS = ['policy', 'character'];
export const DEFENSE_OPTIONS = ['denial', 'shift_blame', 'minimize', 'corrective', 'apology'];
export const NO_TARGET = 'none';
export const OTHER_ACTOR = 'other_actor'; // 政黨、政府等不在名單上的對象
export const HOST = 'mod';
const KNOWN_TOPICS = [...TOPIC_OPTIONS, 'none'];
const KNOWN_DEFENSE = [...DEFENSE_OPTIONS, 'counter_attack', 'not_defense'];
const KNOWN_TARGETS = [NO_TARGET, OTHER_ACTOR, HOST];
export const SPEECH_ACT_OPTIONS = ['question', 'assertion', 'other'];
export const ANSWERED_OPTIONS = ['reply', 'implicit', 'none'];
export const NON_REPLY_OPTIONS = ['ignore_question', 'acknowledge_only', 'question_the_question', 'attack_question', 'attack_questioner', 'decline', 'political_point', 'incomplete_reply', 'repeat_previous', 'already_answered', 'apologise', 'literalism'];
export const FOLLOW_UP_OPTIONS = ['accepts', 'challenges', 're_asks', 'moves_on'];
const UNIT_ID = /^s\d{1,6}$/;
const JUDGMENT_KEY = /^s\d{1,6}:c\d{1,3}$/;
export const POINT_ID = /^p\d{1,4}$/;
export const TITLE_MAX = 40;
const pointNo = (id: string) => Number(id.slice(1));
const sortIds = (ids: readonly string[]) => [...new Set(ids)].sort((a, b) => pointNo(a) - pointNo(b));

// 改過後的標記（新的 Map，原本的不動）
export function withEdits(labels: Iterable<[string, Label]>, edits: LabelEdits | ReadonlyMap<string, LabelEdit> | null | undefined): Map<string, Label> {
  const get = (id: string): LabelEdit | undefined => (edits instanceof Map ? edits.get(id) : (edits as LabelEdits | null | undefined)?.[id]);
  const out = new Map<string, Label>();
  for (const [id, l] of labels) {
    const e = get(id);
    out.set(id, e ? { ...l, ...(e.topic !== undefined ? { topic: e.topic } : {}), ...(e.target !== undefined ? { target: e.target } : {}), ...(e.defenseType !== undefined ? { defenseType: e.defenseType } : {}), ...(e.speechAct !== undefined ? { speechAct: e.speechAct } : {}) } : l);
  }
  return out;
}

// 只留下和模型不一樣的欄位；整句都一樣就拿掉。reply：模型給這個單位的上層（null 是沒有）、追問的反應和討論點。
// 沒有標記的單位（主持人、媒體）只能改討論點
export function trimEdit(edit: LabelEdit, model: Label | undefined, reply: { parent?: string | null; followUp?: string | null; points?: readonly string[] } = {}): LabelEdit | null {
  const out: LabelEdit = {};
  if (edit.points !== undefined) {
    const ids = sortIds(edit.points);
    if (ids.join() !== sortIds(reply.points ?? []).join()) out.points = ids;
  }
  if (!model) return Object.keys(out).length ? out : null;
  if (edit.topic !== undefined && edit.topic !== model.topic) out.topic = edit.topic;
  if (edit.target !== undefined && edit.target !== model.target) out.target = edit.target;
  if (edit.defenseType !== undefined && edit.defenseType !== model.defenseType) out.defenseType = edit.defenseType;
  if (edit.speechAct !== undefined && edit.speechAct !== model.speechAct) out.speechAct = edit.speechAct;
  if (edit.repliesTo !== undefined && edit.repliesTo !== (reply.parent ?? 'none')) out.repliesTo = edit.repliesTo;
  if (edit.followUp !== undefined && edit.followUp !== (reply.followUp ?? undefined)) out.followUp = edit.followUp;
  return Object.keys(out).length ? out : null;
}

/** 討論點的標題：空的或和模型一樣就不留 */
export function trimPointTitle(title: string, model: string): LabelEdit | null {
  const t = [...title.trim()].slice(0, TITLE_MAX).join('');
  return t && t !== model ? { title: t } : null;
}

/** 模型對「問題:候選人」的判斷 */
export interface JudgmentValue {
  answered: string;
  nonReply: string | null;
}

// 問題對某位候選人的判斷：只留下和模型不一樣的；模型沒有判斷這一題時，使用者選的都留著
export function trimJudgment(edit: LabelEdit, model: JudgmentValue | undefined): LabelEdit | null {
  const out: LabelEdit = {};
  if (edit.answered !== undefined && edit.answered !== model?.answered) out.answered = edit.answered;
  if (edit.nonReply !== undefined && edit.nonReply !== (model?.nonReply ?? undefined)) out.nonReply = edit.nonReply;
  return Object.keys(out).length ? out : null;
}

type EditsLike = LabelEdits | ReadonlyMap<string, LabelEdit> | null | undefined;
const editOf = (edits: EditsLike, id: string): LabelEdit | undefined => (edits instanceof Map ? edits.get(id) : (edits as LabelEdits | null | undefined)?.[id]);

/** 改過後的上層：使用者改的優先（'none' 是沒有上層） */
export function effParent(id: string, replies: ReadonlyMap<string, string | null>, edits: EditsLike): string | null {
  const e = editOf(edits, id)?.repliesTo;
  if (e !== undefined) return e === 'none' ? null : e;
  return replies.get(id) ?? null;
}

/** 改過後的追問反應 */
export function effFollowUp(id: string, followUps: ReadonlyMap<string, { kind: string }>, edits: EditsLike): string | null {
  return editOf(edits, id)?.followUp ?? followUps.get(id)?.kind ?? null;
}

/** 改過後的「問題:候選人」判斷；只有「沒有回答」才有方式（沒選時是 null） */
export function effJudgment(key: string, judgments: ReadonlyMap<string, JudgmentValue>, edits: EditsLike): JudgmentValue | null {
  const m = judgments.get(key);
  const e = editOf(edits, key);
  if (!m && !e?.answered) return null;
  const answered = e?.answered ?? m!.answered;
  if (answered !== 'none') return { answered, nonReply: null };
  return { answered, nonReply: e?.nonReply ?? m?.nonReply ?? null };
}

// 伺服器收到的 edits：句子編號對應到只含已知欄位、已知值的物件。不對就回 null。target 可以是候選人的編號（c1、c2…）
export function parseEdits(x: unknown): LabelEdits | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const entries = Object.entries(x as Record<string, unknown>);
  if (entries.length > 50000) return null;
  const out: LabelEdits = {};
  for (const [id, raw] of entries) {
    if (!id || id.length > 40 || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const e: LabelEdit = {};
    const judgment = id.includes(':');
    if (judgment && !JUDGMENT_KEY.test(id)) return null;
    const point = POINT_ID.test(id);
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (point) {
        if (k === 'title' && typeof v === 'string' && v.trim() && [...v].length <= TITLE_MAX) e.title = v.trim();
        else return null;
        continue;
      }
      if (k === 'points') {
        if (!UNIT_ID.test(id) || !Array.isArray(v) || v.length > 200 || !v.every((p) => typeof p === 'string' && POINT_ID.test(p)) || new Set(v).size !== v.length) return null;
        e.points = sortIds(v as string[]);
        continue;
      }
      if (judgment) {
        if (k === 'answered' && typeof v === 'string' && ANSWERED_OPTIONS.includes(v)) e.answered = v;
        else if (k === 'nonReply' && typeof v === 'string' && NON_REPLY_OPTIONS.includes(v)) e.nonReply = v;
        else return null;
        continue;
      }
      if (k === 'speechAct' && typeof v === 'string' && SPEECH_ACT_OPTIONS.includes(v)) e.speechAct = v;
      else if (k === 'repliesTo' && typeof v === 'string' && (v === 'none' || UNIT_ID.test(v))) e.repliesTo = v;
      else if (k === 'followUp' && typeof v === 'string' && FOLLOW_UP_OPTIONS.includes(v)) e.followUp = v;
      else if (k === 'topic' && typeof v === 'string' && KNOWN_TOPICS.includes(v)) e.topic = v;
      else if (k === 'defenseType' && typeof v === 'string' && KNOWN_DEFENSE.includes(v)) e.defenseType = v;
      else if (k === 'target' && typeof v === 'string' && (KNOWN_TARGETS.includes(v) || /^c\d{1,3}$/.test(v))) e.target = v;
      else return null;
    }
    if (Object.keys(e).length) out[id] = e;
  }
  return out;
}
