// 使用者在逐句清單改的細節（主題、攻擊對象、防禦方式、有沒有具體證據）。類別另外存在 overrides。
// 模型原本的判斷不動：這裡只放「和模型不一樣」的欄位；伺服器、網頁和發佈都用 withEdits 取得改過後的標記
import type { Label } from './types.ts';

export interface LabelEdit {
  topic?: string;
  target?: string;
  defenseType?: string;
  hasEvidence?: boolean;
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

export const EVIDENCE = 0.5; // 和統計用的門檻一樣：機率超過這個就算有具體證據
export const hasEvidence = (l: Pick<Label, 'hasEvidence'>) => l.hasEvidence > EVIDENCE;

// 改過後的標記（新的 Map，原本的不動）。hasEvidence 的改動變成 1 或 0
export function withEdits(labels: Iterable<[string, Label]>, edits: LabelEdits | ReadonlyMap<string, LabelEdit> | null | undefined): Map<string, Label> {
  const get = (id: string): LabelEdit | undefined => (edits instanceof Map ? edits.get(id) : (edits as LabelEdits | null | undefined)?.[id]);
  const out = new Map<string, Label>();
  for (const [id, l] of labels) {
    const e = get(id);
    out.set(id, e ? { ...l, ...(e.topic !== undefined ? { topic: e.topic } : {}), ...(e.target !== undefined ? { target: e.target } : {}), ...(e.defenseType !== undefined ? { defenseType: e.defenseType } : {}), ...(e.hasEvidence !== undefined ? { hasEvidence: e.hasEvidence ? 1 : 0 } : {}) } : l);
  }
  return out;
}

// 只留下和模型不一樣的欄位；整句都一樣就拿掉
export function trimEdit(edit: LabelEdit, model: Label | undefined): LabelEdit | null {
  if (!model) return null;
  const out: LabelEdit = {};
  if (edit.topic !== undefined && edit.topic !== model.topic) out.topic = edit.topic;
  if (edit.target !== undefined && edit.target !== model.target) out.target = edit.target;
  if (edit.defenseType !== undefined && edit.defenseType !== model.defenseType) out.defenseType = edit.defenseType;
  if (edit.hasEvidence !== undefined && edit.hasEvidence !== hasEvidence(model)) out.hasEvidence = edit.hasEvidence;
  return Object.keys(out).length ? out : null;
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
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (k === 'topic' && typeof v === 'string' && KNOWN_TOPICS.includes(v)) e.topic = v;
      else if (k === 'defenseType' && typeof v === 'string' && KNOWN_DEFENSE.includes(v)) e.defenseType = v;
      else if (k === 'target' && typeof v === 'string' && (KNOWN_TARGETS.includes(v) || /^c\d{1,3}$/.test(v))) e.target = v;
      else if (k === 'hasEvidence' && typeof v === 'boolean') e.hasEvidence = v;
      else return null;
    }
    if (Object.keys(e).length) out[id] = e;
  }
  return out;
}
