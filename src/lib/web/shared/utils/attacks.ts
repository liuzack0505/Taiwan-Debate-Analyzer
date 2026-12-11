import type { Label, Sentence } from '#lib/definition/type/unit.ts';

export interface AttackItem {
  attack: Sentence;
  replies: Sentence[];
}

const byTime = (a: Sentence, b: Sentence) => a.start - b.start || a.idx - b.idx;

interface AttackQuery {
  sentences: readonly Sentence[];
  labels: ReadonlyMap<string, Pick<Label, 'target'>>;
  eff: (id: string) => string | undefined;
  attacker: string;
  /** 候選人的 id，或 'other_actor'（政黨、政府等不在名單上的對象） */
  target: string;
}

export function attacksOf({ sentences, labels, eff, attacker, target }: AttackQuery): Sentence[] {
  return sentences
    .filter((s) => s.speaker === attacker && eff(s.id) === 'attack' && labels.get(s.id)?.target === target)
    .sort(byTime);
}

export function attackPairs({ repliesTo, ...q }: AttackQuery & { repliesTo: (id: string) => string[] }): AttackItem[] {
  const byId = new Map(q.sentences.map((s) => [s.id, s]));
  return attacksOf(q).map((attack) => ({
    attack,
    replies: repliesTo(attack.id)
      .map((id) => byId.get(id))
      .filter((s): s is Sentence => Boolean(s && s.speaker === q.target))
      .sort(byTime),
  }));
}
