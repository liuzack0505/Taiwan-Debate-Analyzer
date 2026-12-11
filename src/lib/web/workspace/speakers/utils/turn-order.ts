// 檢查發言順序：主持人或媒體的一輪和候選人的一輪通常輪流出現，很少有兩位候選人直接接著講。
// 這只是給使用者看的提醒（講者模型標錯、少了一輪主持人的話，或兩輪其實是同一輪），不擋任何步驟，也不改任何資料。
// 純函式，網頁和測試共用。
import { kindAt, type Section, type SectionKind } from '#lib/rule/exchanges.ts';
import type { Turn } from '#lib/rule/turns.ts';

export interface TurnOrderCheck {
  /** 前一輪候選人的第一個 cue */
  prev: number;
  /** 這一輪（接著前一輪）候選人的第一個 cue */
  at: number;
  speakers: [string, string];
  /** 這一輪所在的段落種類，沒分類是 null */
  kind: SectionKind | null;
}

const isCandidate = (id: string) => /^c\d+$/.test(id);

/**
 * 相鄰的兩輪（都沒被略過）都是候選人、而且不是同一位時，回傳一筆提醒；例外：兩輪裡有一輪在交叉詰問，候選人本來就直接輪流發言（段落的邊界常差一輪，所以只要有一輪在交叉詰問就不算）。
 * 主持人和媒體之間（主持人介紹媒體、媒體問完換回主持人）是正常的交接，不算；中間隔著略過的一輪也不算。
 * 提問段落、申論段落、沒分類的地方都算。
 */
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
