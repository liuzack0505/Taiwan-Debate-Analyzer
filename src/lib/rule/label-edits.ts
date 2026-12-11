import type { Label } from '#lib/definition/type/unit.ts';

export interface LabelEdit {
  topic?: string;
  target?: string;
  defenseType?: string;
}
export type LabelEdits = Record<string, LabelEdit>;

export const TOPIC_OPTIONS = ['policy', 'character'];
export const DEFENSE_OPTIONS = ['denial', 'shift_blame', 'minimize', 'corrective', 'apology'];
export const NO_TARGET = 'none';
export const OTHER_ACTOR = 'other_actor';
export const HOST = 'mod';
const KNOWN_TOPICS = [...TOPIC_OPTIONS, 'none'];
const KNOWN_DEFENSE = [...DEFENSE_OPTIONS, 'counter_attack', 'not_defense'];
const KNOWN_TARGETS = [NO_TARGET, OTHER_ACTOR, HOST];

type EditsLike = LabelEdits | ReadonlyMap<string, LabelEdit> | null | undefined;
const editOf = (edits: EditsLike, id: string): LabelEdit | undefined =>
  edits instanceof Map ? edits.get(id) : (edits as LabelEdits | null | undefined)?.[id];

export function withEdits(labels: Iterable<[string, Label]>, edits: EditsLike): Map<string, Label> {
  const out = new Map<string, Label>();
  for (const [id, l] of labels) {
    const e = editOf(edits, id);
    out.set(
      id,
      e
        ? {
            ...l,
            ...(e.topic !== undefined ? { topic: e.topic } : {}),
            ...(e.target !== undefined ? { target: e.target } : {}),
            ...(e.defenseType !== undefined ? { defenseType: e.defenseType } : {}),
          }
        : l,
    );
  }
  return out;
}

export function trimEdit(edit: LabelEdit, model: Label | undefined): LabelEdit | null {
  if (!model) return null;
  const out: LabelEdit = {};
  if (edit.topic !== undefined && edit.topic !== model.topic) out.topic = edit.topic;
  if (edit.target !== undefined && edit.target !== model.target) out.target = edit.target;
  if (edit.defenseType !== undefined && edit.defenseType !== model.defenseType) out.defenseType = edit.defenseType;
  return Object.keys(out).length ? out : null;
}

export function parseEdits(x: unknown): LabelEdits | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const entries = Object.entries(x as Record<string, unknown>);
  if (entries.length > 50000) return null;
  const out: LabelEdits = {};
  for (const [id, raw] of entries) {
    if (!id || id.length > 40 || id.includes(':') || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const e: LabelEdit = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (k === 'topic' && typeof v === 'string' && KNOWN_TOPICS.includes(v)) e.topic = v;
      else if (k === 'defenseType' && typeof v === 'string' && KNOWN_DEFENSE.includes(v)) e.defenseType = v;
      else if (k === 'target' && typeof v === 'string' && (KNOWN_TARGETS.includes(v) || /^c\d{1,3}$/.test(v)))
        e.target = v;
      else return null;
    }
    if (Object.keys(e).length) out[id] = e;
  }
  return out;
}
