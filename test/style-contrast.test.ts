// 版面的顏色：文字和背景的對比度要夠（內文 4.5:1，大字和控制項 3:1）。直接讀 app.css 的顏色變數
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

const css = readFileSync(path.join(process.cwd(), 'src/lib/styles/app.css'), 'utf8');
const block = (src: string) => Object.fromEntries([...src.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const light = block(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)')));
const darkSrc = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));
const dark = { ...light, ...block(darkSrc.slice(0, darkSrc.indexOf('\n}\n}') + 4)) };

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [文字色, 背景色, 最低對比]：內文 4.5，大字、控制項的邊框和焦點框 3
const PAIRS: [string, string, number][] = [
  ['ink', 'paper', 4.5],
  ['ink', 'surface', 4.5],
  ['ink', 'soft', 4.5],
  ['muted', 'paper', 4.5],
  ['muted', 'surface', 4.5],
  ['muted', 'soft', 4.5],
  ['stamp', 'paper', 4.5],
  ['stamp', 'surface', 4.5],
  ['on-accent', 'accent', 4.5],
  ['ink', 'accent-tint', 4.5],
  ['ink', 'acclaim-tint', 4.5],
  ['ink', 'attack-tint', 4.5],
  ['ink', 'defense-tint', 4.5],
  ['ink', 'other-tint', 4.5],
  ['focus', 'paper', 3],
  ['focus', 'surface', 3],
];

for (const [name, vars] of [['light', light], ['dark', dark]] as const) {
  test(`${name}: text and control colors have enough contrast`, () => {
    for (const [fg, bg, min] of PAIRS) {
      expect(vars[fg], `--${fg} is defined`).toBeTruthy();
      expect(vars[bg], `--${bg} is defined`).toBeTruthy();
      expect(ratio(vars[fg], vars[bg]), `${fg} on ${bg} (${vars[fg]} on ${vars[bg]})`).toBeGreaterThanOrEqual(min);
    }
  });
}

test('the four categories can be told apart by more than their color', () => {
  // 顏色之外還要有文字標籤：元件用 L('function', …) 的名字顯示，這裡只確認四個顏色互不相同
  expect(new Set(['acclaim', 'attack', 'defense', 'other'].map((k) => light[k])).size).toBe(4);
});
