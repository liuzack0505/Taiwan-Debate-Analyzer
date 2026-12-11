<script lang="ts">
  import { sectionAt, type SectionKind } from '#lib/rule/exchanges.ts';
  import type { AnalysisView } from '../utils/analysis-view.ts';
  import { cellOrFirst, clampIndex } from '../utils/selection.ts';
  import AttackDetails from './AttackDetails.svelte';
  import AttackMatrix from './AttackMatrix.svelte';
  import Composition from './Composition.svelte';

  let {
    analysis,
    onSeek,
    intro = '',
  }: {
    analysis: AnalysisView;
    onSeek?: (t: number) => void;
    intro?: string;
  } = $props();
  const who = (id: string) => analysis.who(id);

  let only = $state<SectionKind | 'all'>('all');
  let inView = $derived(
    only === 'all' ? analysis.units : analysis.units.filter((s) => sectionAt(analysis.sections, s.cue) === only),
  );

  let targets = $derived([...analysis.cands.map((c) => c.id), 'other_actor']);
  const pairsOf = (a: string, t: string) => analysis.attacks(a, t, inView);
  const attackCount = (a: string, t: string) => pairsOf(a, t).length;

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
