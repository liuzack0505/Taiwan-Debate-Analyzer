// 「誰攻擊誰」矩陣的每一格是哪幾句話，以及被攻擊的人怎麼回應。網頁和公開網站都用這一支算，不呼叫 API。
// 回應來自回應連結：被攻擊的候選人的單位，上層（使用者改過的優先）是這句攻擊的，不管它的類別。
import type { Label, Sentence } from './types.ts';

/** 一句攻擊，和回應它的單位（依時間順序，可能沒有） */
export interface AttackItem {
  attack: Sentence;
  replies: Sentence[];
}

const byTime = (a: Sentence, b: Sentence) => a.start - b.start || a.idx - b.idx;

interface AttackQuery {
  sentences: readonly Sentence[];
  labels: ReadonlyMap<string, Label>;
  eff: (id: string) => string | undefined;
  attacker: string;
  /** 候選人的 id，或 'other_actor'（政黨、政府等不在名單上的對象） */
  target: string;
}

/** attacker 說的、有效類別（使用者手動改過的優先）是攻擊、對象是 target 的單位，依時間順序 */
export function attacksOf({ sentences, labels, eff, attacker, target }: AttackQuery): Sentence[] {
  return sentences.filter((s) => s.speaker === attacker && eff(s.id) === 'attack' && labels.get(s.id)?.target === target).sort(byTime);
}

/** 每一句攻擊附上它的回應：target 說的、上層是這句攻擊的單位（任何類別）。對象不是候選人就沒有回應 */
export function attackPairs({ parentOf, ...q }: AttackQuery & { parentOf: (id: string) => string | null | undefined }): AttackItem[] {
  const attacks = attacksOf(q);
  if (!attacks.length) return [];
  const ids = new Set(attacks.map((a) => a.id));
  const replies = new Map<string, Sentence[]>();
  for (const s of q.sentences) {
    if (s.speaker !== q.target) continue;
    const p = parentOf(s.id);
    if (!p || !ids.has(p)) continue;
    if (!replies.has(p)) replies.set(p, []);
    replies.get(p)!.push(s);
  }
  return attacks.map((attack) => ({ attack, replies: (replies.get(attack.id) ?? []).sort(byTime) }));
}
