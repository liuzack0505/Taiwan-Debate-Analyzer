// 「誰攻擊誰」矩陣的每一格是哪幾句話，以及被攻擊的人怎麼回應。網頁和公開網站都用這一支算，不呼叫 API。
// 回應來自交鋒（rule/exchanges.ts 的 repliesTo）：被攻擊的候選人回應或反應這句攻擊的單位，不管它的類別。
import type { Label, Sentence } from '#lib/definition/type/unit.ts';

/** 一句攻擊，和回應它的單位（依時間順序，可能沒有） */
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

/** attacker 說的、有效類別（使用者手動改過的優先）是攻擊、對象是 target 的單位，依時間順序 */
export function attacksOf({ sentences, labels, eff, attacker, target }: AttackQuery): Sentence[] {
  return sentences
    .filter((s) => s.speaker === attacker && eff(s.id) === 'attack' && labels.get(s.id)?.target === target)
    .sort(byTime);
}

/** 每一句攻擊附上它的回應：target 說的、回應或反應這句攻擊（或它開啟的交鋒裡的單位）的單位，任何類別。對象不是候選人就沒有回應 */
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
