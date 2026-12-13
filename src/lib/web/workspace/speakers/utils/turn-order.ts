import { kindAt, type Section, type SectionKind } from '#lib/rule/exchanges.ts';
import type { Turn } from '#lib/rule/turns.ts';

export interface TurnOrderCheck {
  prev: number;
  at: number;
  speakers: [string, string];
  kind: SectionKind | null;
}

const isCandidate = (id: string) => /^c\d+$/.test(id);

/** 交叉詰問時候選人本來就直接輪流發言；段落的邊界常差一輪，所以只要有一輪在交叉詰問就不算 */
export function turnOrderChecks(turns: Turn[], sections: Section[] | null | undefined): TurnOrderCheck[] {
  const out: TurnOrderCheck[] = [];
  for (let k = 1; k < turns.length; k++) {
    const a = turns[k - 1];
    const b = turns[k];
    if (a.trimmed || b.trimmed || a.speaker === b.speaker || !isCandidate(a.speaker) || !isCandidate(b.speaker))
      continue;
    const kind = kindAt(sections, b.from);
    if (kind === 'cross' || kindAt(sections, a.from) === 'cross') continue;
    out.push({ prev: a.from, at: b.from, speakers: [a.speaker, b.speaker], kind });
  }
  return out;
}
