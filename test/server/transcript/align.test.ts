import assert from 'node:assert/strict';
import { test } from 'vitest';
import { alignChars } from '#lib/server/transcript/align.ts';

const matched = (map: Int32Array) => [...map].filter((x) => x >= 0).length;
const isMonotonic = (map: Int32Array) => {
  let last = -1;
  for (const x of map) {
    if (x < 0) continue;
    if (x <= last) return false;
    last = x;
  }
  return true;
};
const equalChars = (a: string, b: string, map: Int32Array) => {
  const A = [...a];
  const B = [...b];
  return [...map].every((x, i) => x < 0 || A[i] === B[x]);
};

test('identical text maps every character to itself; empty inputs give an empty or all-unmatched map', () => {
  const t = '各位觀眾大家好今天談預算';
  assert.deepEqual(
    [...alignChars(t, t)],
    [...t].map((_, i) => i),
  );
  assert.deepEqual([...alignChars('', t)], []);
  assert.deepEqual([...alignChars('甲乙丙', '')], [-1, -1, -1]);
});

test('a substituted character stays unmatched and its neighbours still line up', () => {
  const a = '我的中觀路線才可以真正地遠離衝突';
  const b = '我的中官路線才可以真正地遠離衝突';
  const map = alignChars(a, b);
  assert.equal(map[3], -1);
  assert.equal(matched(map), [...a].length - 1);
  assert.ok(isMonotonic(map) && equalChars(a, b, map));
  assert.equal(map[4], 4);
});

test('inserted and deleted characters shift the mapping without losing the rest', () => {
  const a = '獨裁和阿爸的經營底下不僅弊病叢生也是弊案不斷';
  const b = '獨裁和惡霸的經營底下啊不僅弊病叢生也是弊案不斷哦'; // 阿爸→惡霸（替換）、多了「啊」「哦」
  const map = alignChars(a, b);
  const ca = [...a];
  const cb = [...b];
  assert.ok(isMonotonic(map) && equalChars(a, b, map));
  assert.equal(map[ca.indexOf('不')], cb.indexOf('不'));
  assert.equal(map[ca.indexOf('斷')], cb.indexOf('斷'));
  assert.equal(map[ca.indexOf('阿')], -1);
  assert.equal(matched(map), ca.length - 2);
});

// 固定亂數，結果每次都一樣
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 用一份很長的亂數文字做出「另一份」：隨機替換、刪除、插入，中間再整段刪掉一塊、整段插入一塊（只有一邊有的文字）
function mutate(n: number, seed: number) {
  const r = rng(seed);
  const ch = () => String.fromCharCode(0x4e00 + Math.floor(r() * 2500));
  const a = Array.from({ length: n }, ch);
  const b = [];
  const truth = new Array(n).fill(-1); // a 的第 i 個字在 b 的位置（沒被刪、沒被替換才算）
  for (let i = 0; i < n; i++) {
    if (i === Math.floor(n / 3)) i += 1500; // 整段只有 a 有
    if (i >= n) break;
    if (i === Math.floor((n * 2) / 3)) for (let k = 0; k < 1000; k++) b.push(ch()); // 整段只有 b 有
    const x = r();
    if (x < 0.01) continue; // 刪除
    if (x < 0.02) for (let k = 0, len = 1 + Math.floor(r() * 5); k < len; k++) b.push(ch()); // 插入一小段
    if (x > 0.95) {
      b.push(ch()); // 替換
      continue;
    }
    truth[i] = b.length;
    b.push(a[i]);
  }
  return { a: a.join(''), b: b.join(''), truth };
}

test('a 24,000-character text against a damaged copy aligns correctly and fast', { timeout: 60000 }, () => {
  const { a, b, truth } = mutate(24000, 7);
  const t0 = performance.now();
  const map = alignChars(a, b);
  const ms = performance.now() - t0;
  assert.ok(ms < 5000, `took ${Math.round(ms)} ms`);
  assert.ok(isMonotonic(map) && equalChars(a, b, map));
  const known = truth.map((t, i) => [i, t]).filter(([, t]) => t >= 0);
  const right = known.filter(([i, t]) => map[i] === t).length;
  assert.ok(right / known.length > 0.97, `correct ${right} of ${known.length}`);
  // 沒有對的字不該被硬配到別的地方太多
  const wrong = known.filter(([i, t]) => map[i] >= 0 && map[i] !== t).length;
  assert.ok(wrong / known.length < 0.005, `wrong ${wrong}`);
});

test('texts with nothing in common do not hang and do not match much', { timeout: 30000 }, () => {
  const r = rng(3);
  const make = (n: number, off: number) =>
    Array.from({ length: n }, () => String.fromCharCode(off + Math.floor(r() * 2000))).join('');
  const map = alignChars(make(20000, 0x4e00), make(20000, 0x6e00));
  assert.ok(isMonotonic(map));
  assert.ok(matched(map) < 200);
});
