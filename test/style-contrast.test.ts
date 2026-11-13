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
  ['ink', 'verdict-bg', 4.5],
  ['verdict-yes', 'verdict-bg', 3],
  ['verdict-part', 'verdict-bg', 3],
  ['verdict-no', 'verdict-bg', 3],
  ['focus', 'paper', 3],
  ['focus', 'surface', 3],
  ['focus', 'accent-tint', 3], // 焦點框在滑鼠停留的底色旁邊也看得到
  ['accent-text', 'surface', 4.5], // 外框按鈕（發佈）的字
  ['accent-text', 'paper', 4.5],
  ['sec-ink', 'surface', 3], // 段落帶：交叉詰問（深灰）在卡片上看得到
  ['sec-ink', 'sec-statement', 3], // 提問的斜線在申論的淺灰上看得到，交叉詰問和申論分得開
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

// 鍵盤的焦點框不能被拿掉：有 :focus 或 :focus-visible 又寫 outline: none 的規則，只能是 :not(:focus-visible)（滑鼠點的時候）。
// 檢查 app.css 和讀文章的元件（逐字稿、探索頁）
test('keyboard focus keeps a visible ring in the reading surfaces', () => {
  const files = ['src/lib/styles/app.css', 'src/lib/components/explore/ExploreArticle.svelte', 'src/lib/components/explore/ExplorePage.svelte', 'src/lib/components/Transcript.svelte'];
  for (const f of files) {
    const src = readFileSync(path.join(process.cwd(), f), 'utf8');
    for (const m of src.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const [sel, body] = [m[1].trim(), m[2]];
      if (!/outline:\s*none/.test(body) || !/:focus/.test(sel)) continue;
      const bad = sel.split(',').filter((part) => /:focus/.test(part) && !/:focus:not\(:focus-visible\)/.test(part));
      expect(bad, `${f}: ${sel}`).toEqual([]);
    }
  }
  // 探索頁的單位和逐字稿的一行：鍵盤的焦點是 2 px 的焦點色
  expect(readFileSync(path.join(process.cwd(), 'src/lib/components/explore/ExploreArticle.svelte'), 'utf8')).toMatch(/\.u:focus-visible \{ outline: 2px solid var\(--focus\)/);
  expect(css).toMatch(/\.line:focus-visible[^{]*\{ outline: 2px solid var\(--focus\)/);
});

// 段落的記號只用灰色（不用色相），才不會看成候選人的顏色或強調色；每一種都和每位候選人的顏色差很多
test('the section marks are grey and unlike every candidate colour', async () => {
  const { PALETTE } = await import('../src/lib/client/util.ts');
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (const vars of [light, dark]) {
    for (const k of ['sec-statement', 'sec-ink']) {
      const c = rgb(vars[k]);
      expect(Math.max(...c) - Math.min(...c), `--${k} ${vars[k]} is grey`).toBeLessThanOrEqual(16);
    }
  }
  for (const hex of PALETTE) {
    const c = rgb(hex);
    expect(Math.max(...c) - Math.min(...c), `candidate colour ${hex} has a hue`).toBeGreaterThan(16);
  }
  // 舊的有顏色的段落變數不見了
  expect(css).not.toMatch(/--sec-(question|cross):/);
});

// 首頁的五個步驟不是按鈕：沒有陰影、手指游標或滑鼠停留的效果（openspec polish-layout）
test('the home step list has no button look', () => {
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => /\.how\b/.test(m[1]));
  expect(rules.length).toBeGreaterThan(0);
  for (const [, sel, body] of rules) {
    expect(sel, 'no hover or active rule').not.toMatch(/:hover|:active/);
    expect(body, sel).not.toMatch(/box-shadow|cursor:\s*pointer|transform/);
  }
});
