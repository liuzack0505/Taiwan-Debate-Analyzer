// 「誰攻擊誰」矩陣的每一格是哪幾句話，以及被攻擊的人怎麼回應。網頁用這一支算（之後的唯讀網站也能用），不呼叫 API。
import type { Label, Sentence } from './types.ts';

/** 一句攻擊，和連到它的防禦句（依時間順序，可能沒有） */
export interface AttackItem {
  attack: Sentence;
  replies: Sentence[];
}

const byTime = (a: Sentence, b: Sentence) => a.start - b.start || a.idx - b.idx;

/**
 * attacker 說的、有效類別（使用者手動改過的優先）是攻擊、對象是 target 的句子，依時間順序；
 * 每一句附上 links（防禦句 id → 它回應的攻擊句 id）連到它、有效類別是防禦的句子。
 * target 是候選人的 id，或 'other_actor'（政黨、政府等不在名單上的對象）
 */
export function attackPairs({
  sentences,
  labels,
  eff,
  links,
  attacker,
  target,
}: {
  sentences: readonly Sentence[];
  labels: ReadonlyMap<string, Label>;
  eff: (id: string) => string | undefined;
  links: ReadonlyMap<string, string>;
  attacker: string;
  target: string;
}): AttackItem[] {
  const attacks = sentences.filter((s) => s.speaker === attacker && eff(s.id) === 'attack' && labels.get(s.id)?.target === target).sort(byTime);
  if (!attacks.length) return [];
  const replies = new Map<string, Sentence[]>();
  const byId = new Map(sentences.map((s) => [s.id, s]));
  for (const [def, att] of links) {
    const d = byId.get(def);
    if (!d || eff(def) !== 'defense') continue;
    if (!replies.has(att)) replies.set(att, []);
    replies.get(att)!.push(d);
  }
  return attacks.map((attack) => ({ attack, replies: (replies.get(attack.id) ?? []).sort(byTime) }));
}
