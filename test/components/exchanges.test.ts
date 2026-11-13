// 交鋒：只有每位候選人被問的問題有沒有回答的表（回應鏈的畫面之後再決定）；沒有分析過。統計的段落篩選
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { labeled, whoOf } from '../../src/lib/client/util.ts';
import Exchanges from '../../src/lib/components/Exchanges.svelte';
import Stats from '../../src/lib/components/Stats.svelte';
import type { Section } from '../../src/lib/shared/exchanges.ts';
import { ANSWERED_LABELS, FOLLOW_UP_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';
import type { Candidate, Label, Sentence } from '../../src/lib/shared/types.ts';

const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }];
const cands = labeled(candidates);
const who = (id: string) => whoOf(candidates, id);
const NAMES: Record<string, Record<string, string>> = { answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, followUp: FOLLOW_UP_LABELS, section: SECTION_LABELS, function: FUNCTION_LABELS };
const L = (k: string, key: string) => NAMES[k]?.[key] ?? key;
const texts = ['請問兩位怎麼改善交通？', '我會蓋捷運。', '先講我的政績。', '你沒有回答。', '我的申論。'];
const speakers = ['mod', 'c1', 'c2', 'c1', 'c2'];
const units: Sentence[] = texts.map((text, idx) => ({ id: `s${idx}`, idx, speaker: speakers[idx], start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
const judgments: Record<string, { answered: string; nonReply: string | null }> = { 's0:c1': { answered: 'reply', nonReply: null }, 's0:c2': { answered: 'none', nonReply: 'political_point' } };
const sections: Section[] = [{ from: 0, to: 3, kind: 'question' }, { from: 4, to: 4, kind: 'statement' }];

let target: HTMLElement;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => target.remove());
const q = <T extends Element = HTMLElement>(s: string) => target.querySelector<T>(s);
function show(props: Record<string, unknown> = {}) {
  const c = mount(Exchanges, {
    target,
    props: {
      units,
      judgmentKeys: Object.keys(judgments),
      judgmentOf: (k: string) => judgments[k] ?? null,
      sections,
      cands,
      L,
      analyzed: true,
      ...props,
    },
  });
  flushSync();
  return { c };
}

test('the counts per candidate and section use the judgments of questions in question rounds and cross-examination', () => {
  const { c } = show();
  expect(q('[data-cand="c1"] [data-kind="question"]')!.textContent).toContain('✓有回答 1・◐隱含回答 0・✕沒有回答 0');
  // 判斷用中性的圖示（不是類別的顏色），表下面說明「隱含」
  expect([...target.querySelectorAll<HTMLElement>('[data-cand="c1"] [data-kind="question"] .vd-ico')].map((i) => i.dataset.answered)).toEqual(['reply', 'implicit', 'none']);
  expect(q('#exchanges-legend')!.textContent).toBe('隱含：沒有直接說，但從內容可推出答案');
  expect(q('[data-cand="c2"] [data-kind="question"]')!.textContent).toContain('沒有回答 1');
  expect(q('[data-cand="c2"] [data-kind="question"]')!.textContent).toContain('轉而談自己的政治論點 1');
  expect(q('[data-cand="c2"] [data-kind="cross"]')!.textContent).toContain('—');
  unmount(c);
});

test('only the table is shown: no chains, no units and no controls; an analysis without exchanges says so', () => {
  const { c } = show();
  expect(q('#exchange-counts')).not.toBeNull();
  expect(target.querySelectorAll('[data-chain], [data-unit], select, button')).toHaveLength(0);
  unmount(c);
  const none = show({ analyzed: false });
  expect(q('#exchanges-none')).not.toBeNull();
  expect(q('#exchange-counts')).toBeNull();
  unmount(none.c);
});

test('the statistics can be limited to one kind of section; the counts follow it', () => {
  const lab = (id: string): [string, Label] => [id, { id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 1, target: 'none', targetConfidence: 1, defenseType: 'not_defense', defenseConfidence: 1 }];
  const labels = new Map([lab('s1'), lab('s2'), lab('s3'), lab('s4')]);
  const c = mount(Stats, { target, props: { sentences: units, labels, eff: (id: string) => labels.get(id)?.function, parentOf: () => null, cands, who, L, sections } });
  flushSync();
  const total = (cid: string) => q(`#comp .comp-card:nth-child(${cid === 'c1' ? 1 : 2}) .comp-total`)!.textContent;
  expect([total('c1'), total('c2')]).toEqual(['共 2 段', '共 2 段']);
  q<HTMLButtonElement>('[data-section-filter="statement"]')!.click();
  flushSync();
  expect([total('c1'), total('c2')]).toEqual(['共 0 段', '共 1 段']);
  q<HTMLButtonElement>('[data-section-filter="all"]')!.click();
  flushSync();
  expect(total('c2')).toBe('共 2 段');
  unmount(c);
});
