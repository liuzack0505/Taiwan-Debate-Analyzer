// 講者在畫面上的名字（Who.displayName）：不是候選人的講者用 ROLE_NAME，元件直接印它；伺服器給模型讀的名字用同一份
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, test } from 'vitest';
import { whoOf } from '#lib/web/util.ts';
import Badge from '#lib/web/shared/components/Badge.svelte';
import { candidateLabels, ROLE_NAME, speakerName } from '#lib/rule/candidates.ts';
import { roleName } from '#lib/server/analysis/exchange-pass.ts';

const candidates = [
  { id: 'c1', number: 1, name: '王小明' },
  { id: 'c2', number: 2, name: '' },
];

let target: HTMLElement | null = null;
afterEach(() => target?.remove());

test('each speaker has one display name: candidates their name (or label), the others their role', () => {
  const names = ['c1', 'c2', 'mod', 'other', 'trimmed', 'c9'].map((id) => whoOf(candidates, id).displayName);
  expect(names).toEqual(['王小明', '2號', '主持人', '媒體提問人', '略過內容', '未知']);
  expect(whoOf(candidates, 'other').role).toBe(true);
  expect(whoOf(candidates, 'c1').role).toBeUndefined();
});

test('a badge shows a media questioner and skipped content by their own names, not as 主持人', () => {
  target = document.createElement('div');
  document.body.append(target);
  const shown = ['other', 'trimmed', 'mod'].map((id) => {
    const c = mount(Badge, { target: target!, props: { who: whoOf(candidates, id) } });
    flushSync();
    const text = target!.textContent;
    unmount(c);
    return text;
  });
  expect(shown).toEqual([
    `${whoOf(candidates, 'other').short}媒體提問人`,
    `${whoOf(candidates, 'trimmed').short}略過內容`,
    '主持主持人',
  ]);
});

test('the names the models read use the same roles', () => {
  const name = speakerName(candidateLabels(candidates));
  expect(['mod', 'other', 'trimmed', 'c1'].map(name)).toEqual([
    ROLE_NAME.mod,
    ROLE_NAME.other,
    ROLE_NAME.trimmed,
    '1號 王小明',
  ]);
  expect(['mod', 'other', 'c1'].map(roleName(candidates))).toEqual(['主持人', '媒體提問人', '王小明']);
});
