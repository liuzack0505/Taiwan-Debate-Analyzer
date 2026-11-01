// 候選人的號次：沒填的自動補上，拖曳換順序時號次跟著順序走。純函式，新分析頁和已存的分析共用

export type Num = number | string | null | undefined;

// 1–99 的整數才算號次；其他（空白、小數、超出範圍）都當作沒填
export function validNumber(v: Num): number | null {
  const n = Number(v);
  return v !== '' && v != null && Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

// 還沒有人用的最小號次；1–99 都用掉了就回 null
export function nextNumber(used: Num[]): number | null {
  const taken = new Set(used.map(validNumber));
  for (let n = 1; n <= 99; n++) if (!taken.has(n)) return n;
  return null;
}

// 沒填號次的列，依列的順序補上還沒有人用的最小號次（已經填的不動）
export function fillNumbers<T extends { number?: Num }>(rows: T[]): T[] {
  const used: Num[] = rows.map((r) => r.number);
  return rows.map((r) => {
    if (validNumber(r.number) !== null) return r;
    const n = nextNumber(used);
    used.push(n);
    return { ...r, number: n };
  });
}

// 把第 from 列移到第 to 列的位置；移完之後，原本那一組號次（由小到大）照新的順序重新分給每一列。
// 所以號次是 1、2、3 的就變成照順序的 1、2、3；是 3、5、7 的還是 3、5、7，只是換了誰拿哪一個
export function moveCandidate<T extends { number?: Num }>(rows: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows;
  const filled = fillNumbers(rows);
  const numbers = filled.map((r) => Number(r.number)).sort((a, b) => a - b);
  const order = [...filled];
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  return order.map((r, i) => ({ ...r, number: numbers[i] })) as T[];
}
