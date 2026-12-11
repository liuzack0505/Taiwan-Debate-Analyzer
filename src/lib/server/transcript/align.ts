// 兩段文字逐字對齊：對 a 的每個字，回傳它在 b 裡對上的位置，對不上是 -1（保證位置由小到大）。
// 做法：先在整段裡找「兩邊都只出現一次」的 8 字片段當錨點（取最長的遞增鏈），錨點之間的空隙再遞迴（片段越來越短），
// 空隙夠小就直接用最長共同子序列（動態規劃）。整場辯論（約 2.4 萬字對 2.2 萬字）只要一兩秒，不需要額外套件。

const DP_CELLS = 4_000_000; // 空隙大小（a 長 × b 長）不超過這個數就直接用動態規劃
const MAX_ANCHOR = 8;
const MIN_ANCHOR = 3;

export function alignChars(a: unknown, b: unknown): Int32Array {
  const A = [...String(a)];
  const B = [...String(b)];
  const map = new Int32Array(A.length).fill(-1);
  align(A, B, 0, A.length, 0, B.length, MAX_ANCHOR, map);
  return map;
}

function align(
  A: string[],
  B: string[],
  aLo: number,
  aHi: number,
  bLo: number,
  bHi: number,
  k: number,
  map: Int32Array,
): void {
  // 頭尾相同的字先對上
  while (aLo < aHi && bLo < bHi && A[aLo] === B[bLo]) map[aLo++] = bLo++;
  while (aLo < aHi && bLo < bHi && A[aHi - 1] === B[bHi - 1]) map[--aHi] = --bHi;
  if (aLo >= aHi || bLo >= bHi) return;
  if ((aHi - aLo) * (bHi - bLo) <= DP_CELLS) return lcs(A, B, aLo, aHi, bLo, bHi, map);
  for (; k >= MIN_ANCHOR; k--) {
    const chain = anchorChain(A, B, aLo, aHi, bLo, bHi, k);
    if (!chain.length) continue;
    let ca = aLo;
    let cb = bLo;
    for (const [i0, j0] of chain) {
      let i = i0;
      let j = j0;
      let len = k;
      const shift = Math.max(ca - i, cb - j); // 和前一個錨點重疊就把這個錨點往後縮
      if (shift > 0) {
        if (shift >= len) continue;
        i += shift;
        j += shift;
        len -= shift;
      }
      align(A, B, ca, i, cb, j, k - 1 >= MIN_ANCHOR ? k - 1 : MIN_ANCHOR, map);
      for (let t = 0; t < len; t++) map[i + t] = j + t;
      ca = i + len;
      cb = j + len;
    }
    align(A, B, ca, aHi, cb, bHi, k - 1 >= MIN_ANCHOR ? k - 1 : MIN_ANCHOR, map);
    return;
  }
  // 沒有任何錨點、空隙又太大：不硬配（全部當對不上）
}

// 兩邊都只出現一次的 k 字片段，取 b 位置遞增的最長鏈 → [[aIndex, bIndex], ...]
function anchorChain(
  A: string[],
  B: string[],
  aLo: number,
  aHi: number,
  bLo: number,
  bHi: number,
  k: number,
): [number, number][] {
  const seen = new Map<string, number>();
  for (let j = bLo; j + k <= bHi; j++) {
    const key = B.slice(j, j + k).join('');
    seen.set(key, seen.has(key) ? -1 : j);
  }
  const pairs: [number, number][] = [];
  const countA = new Map<string, number>();
  for (let i = aLo; i + k <= aHi; i++) {
    const key = A.slice(i, i + k).join('');
    countA.set(key, (countA.get(key) ?? 0) + 1);
  }
  for (let i = aLo; i + k <= aHi; i++) {
    const key = A.slice(i, i + k).join('');
    const j = seen.get(key);
    if (j !== undefined && j >= 0 && countA.get(key) === 1) pairs.push([i, j]);
  }
  // 最長遞增子序列（以 j 為準；pairs 已依 i 遞增）
  const tails: number[] = [];
  const prev: number[] = new Array(pairs.length).fill(-1);
  const tailIdx: number[] = [];
  pairs.forEach(([, j], idx) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < j) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = j;
    tailIdx[lo] = idx;
    prev[idx] = lo > 0 ? tailIdx[lo - 1] : -1;
  });
  const chain: [number, number][] = [];
  for (let idx = tails.length ? tailIdx[tails.length - 1] : -1; idx >= 0; idx = prev[idx]) chain.push(pairs[idx]);
  return chain.reverse();
}

// 小空隙：最長共同子序列，回溯時優先配對（對得上就對）
function lcs(A: string[], B: string[], aLo: number, aHi: number, bLo: number, bHi: number, map: Int32Array): void {
  const n = aHi - aLo;
  const m = bHi - bLo;
  const w = m + 1;
  const L = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i * w + j] =
        A[aLo + i] === B[bLo + j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[aLo + i] === B[bLo + j]) {
      map[aLo + i] = bLo + j;
      i++;
      j++;
    } else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) i++;
    else j++;
  }
  // 空隙越大，零星對上的字越可能是巧合（常用字「的」「是」「我們」到處都有）：連續對上的字數不夠長的整段不要。
  // 要求的長度依空隙大小算，讓「巧合對上」的期望次數低於 0.05（常用字相同的機率約 0.012）
  const need = Math.min(6, Math.max(2, Math.ceil(Math.log(0.05 / (n * m)) / Math.log(0.012))));
  for (let t = aLo; t < aHi; ) {
    if (map[t] < 0) {
      t++;
      continue;
    }
    let e = t + 1;
    while (e < aHi && map[e] === map[e - 1] + 1) e++;
    if (e - t < need) for (let x = t; x < e; x++) map[x] = -1;
    t = e;
  }
}
