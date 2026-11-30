<script lang="ts">
  import { SECTION_KINDS, sectionAt, type Section, type SectionKind } from '#lib/shared/exchanges.ts';
  import type { AnalysisView } from '#lib/client/analysis-view.ts';
  import { FN, FN_VAR, type Who } from '#lib/client/util.ts';
  import Badge from './Badge.svelte';

  // 發言組成：每位候選人各類別的句數、比例和談政策的比例；有段落時可以只看某一種段落（only 可以綁定，讓外面也用同一個篩選）。
  // 只依傳進來的資料畫，不呼叫 API
  let {
    analysis,
    only = $bindable('all'),
    filter = true,
  }: {
    analysis: AnalysisView;
    only?: SectionKind | 'all';
    /** 顯示段落篩選的按鈕（探索頁自己用 ‹ › 切換，傳 false） */
    filter?: boolean;
  } = $props();
  let sentences = $derived(analysis.units);
  let labels = $derived(analysis.labels);
  let cands = $derived(analysis.cands);
  let sections = $derived(analysis.sections);
  const eff = (id: string) => analysis.eff(id);
  const who = (id: string) => analysis.who(id);
  const L = (kind: string, key: string) => analysis.L(kind, key);

  let inView = $derived(only === 'all' ? sentences : sentences.filter((s) => sectionAt(sections, s.cue) === only));
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  function stats(cid: string) {
    const mine = inView.filter((s) => s.speaker === cid && labels.has(s.id));
    const n: Record<string, number> = Object.fromEntries(FN.map((f) => [f, 0]));
    let policy = 0;
    let character = 0;
    for (const s of mine) {
      const l = labels.get(s.id)!;
      const f = eff(s.id)!;
      n[f] = (n[f] || 0) + 1;
      if (f !== 'other') {
        if (l.topic === 'policy') policy++;
        if (l.topic === 'character') character++;
      }
    }
    return { total: mine.length, n, policy, character, substantive: mine.length - n.other };
  }
</script>

{#if filter && sections?.length}
  <div class="filters section-filter" id="section-filter">
    <div class="group">
      <span>段落</span>
      <button class="fpill" type="button" data-section-filter="all" aria-pressed={only === 'all'} onclick={() => (only = 'all')}>全部</button>
      {#each SECTION_KINDS as k (k)}<button class="fpill" type="button" data-section-filter={k} aria-pressed={only === k} onclick={() => (only = k)}>{L('section', k)}</button>{/each}
    </div>
  </div>
{/if}
<div class="comp" id="comp">
  {#each cands as c (c.id)}
    {@const st = stats(c.id)}
    <article class="comp-card">
      <div class="comp-name"><Badge who={who(c.id)} /><span class="comp-total">共 {st.total} 段</span></div>
      <div class="stack" role="img" aria-label="{c.label}：{FN.map((f) => `${L('function', f)} ${st.n[f]} 句`).join('，')}">
        {#each FN.filter((f) => st.n[f]) as f (f)}
          <span style="--k:{FN_VAR[f]};flex:{st.n[f]}" title="{L('function', f)} {st.n[f]} 句"></span>
        {/each}
      </div>
      <div class="comp-legend">
        {#each FN as f (f)}
          <div><i style="--k:{FN_VAR[f]}"></i><span>{L('function', f)}</span><b>{pct(st.n[f], st.total)}%</b></div>
        {/each}
      </div>
      <div class="comp-meta">
        <div><span>實質發言中談政策的比例</span><b>{pct(st.policy, st.substantive)}%</b></div>
      </div>
    </article>
  {/each}
</div>
