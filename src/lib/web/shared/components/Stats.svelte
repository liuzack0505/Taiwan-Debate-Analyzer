<script lang="ts">
  import { sectionAt, type SectionKind } from '#lib/rule/exchanges.ts';
  import type { AnalysisView } from '../utils/analysis-view.ts';
  import { cellOrFirst, clampIndex } from '../utils/selection.ts';
  import AttackDetails from './AttackDetails.svelte';
  import AttackMatrix from './AttackMatrix.svelte';
  import Composition from './Composition.svelte';

  // 統計：每位候選人的發言組成、誰攻擊誰（點格子看攻擊和回應）。
  // 只依傳進來的資料畫，不呼叫 API（唯讀網站也用這個元件）；時間按鈕只回報 onSeek
  let {
    analysis,
    onSeek,
    intro = '',
  }: {
    analysis: AnalysisView;
    onSeek?: (t: number) => void;
    intro?: string; // 「發言組成」標題下的一行說明（公開頁用）
  } = $props();
  const who = (id: string) => analysis.who(id);

  // 只看某一種段落（申論、提問、交叉詰問）的單位（預設全部）
  let only = $state<SectionKind | 'all'>('all');
  let inView = $derived(
    only === 'all' ? analysis.units : analysis.units.filter((s) => sectionAt(analysis.sections, s.cue) === only),
  );

  let targets = $derived([...analysis.cands.map((c) => c.id), 'other_actor']);
  const pairsOf = (a: string, t: string) => analysis.attacks(a, t, inView);
  const attackCount = (a: string, t: string) => pairsOf(a, t).length;

  // 選到的格子（攻擊者、對象）。沒選、或那一格已經沒有攻擊（手動改了類別）就用第一個有攻擊的格子；一格也沒有就是 null
  let picked = $state<{ a: string; t: string } | null>(null);
  let atkIndex = $state(0);
  let firstCell = $derived.by(() => {
    for (const a of analysis.cands)
      for (const t of targets) if (t !== a.id && attackCount(a.id, t)) return { a: a.id, t };
    return null;
  });
  let cell = $derived(cellOrFirst(picked, (c) => attackCount(c.a, c.t), firstCell));
  let pairItems = $derived(cell ? pairsOf(cell.a, cell.t) : []);
  let atkAt = $derived(clampIndex(atkIndex, pairItems.length));
  const pickCell = (a: string, t: string) => {
    picked = { a, t };
    atkIndex = 0;
  };
  let targetInfo = $derived(
    cell ? (cell.t === 'other_actor' ? { label: '非候選人' } : { label: who(cell.t).label, who: who(cell.t) }) : null,
  );
</script>

<section class="sec" aria-labelledby="h-overview">
  <h2 id="h-overview">發言組成</h2>
  {#if intro}<p class="intro">{intro}</p>{/if}
  <Composition {analysis} bind:only />
</section>

<section class="sec" aria-labelledby="h-matrix">
  <h2 id="h-matrix">攻擊誰</h2>
  <div class="matrix-wrap">
    <div class="matrix-main">
      <AttackMatrix {analysis} units={inView} selected={cell} onCell={pickCell} />
    </div>
    <AttackDetails attacker={cell ? who(cell.a) : null} target={targetInfo} items={pairItems} index={atkAt} {analysis} onIndex={(i) => (atkIndex = i)} {onSeek} />
  </div>
</section>
