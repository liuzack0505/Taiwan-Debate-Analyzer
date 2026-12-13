<script lang="ts">
  import { attacksOf } from '../utils/attacks.ts';
  import type { Sentence } from '#lib/definition/type/unit.ts';
  import type { AnalysisView } from '../utils/analysis-view.ts';
  import type { Who } from '../../util.ts';
  import Badge from './Badge.svelte';

  let {
    analysis,
    units,
    selected = null,
    onCell,
  }: {
    analysis: AnalysisView;
    units?: Sentence[];
    selected?: { a: string; t: string } | null;
    onCell: (a: string, t: string) => void;
  } = $props();
  let cands = $derived(analysis.cands);
  const who = (id: string) => analysis.who(id);

  let targets = $derived([...cands.map((c) => c.id), 'other_actor']);
  const count = (a: string, t: string) =>
    attacksOf({
      sentences: units ?? analysis.units,
      labels: analysis.labels,
      eff: analysis.eff,
      attacker: a,
      target: t,
    }).length;
</script>

<div class="matrix-box">
  <table class="matrix">
    <thead><tr><th scope="col">攻擊者 ＼ 對象</th>{#each cands as c (c.id)}<th scope="col">{c.name || c.label}</th>{/each}<th scope="col">非候選人</th></tr></thead>
    <tbody>
      {#each cands as a (a.id)}
        <tr>
          <th scope="row"><Badge who={who(a.id)} variant="dot" /></th>
          {#each targets as t (t)}
            {#if t === a.id}<td><span class="cell dash">—</span></td>
            {:else}
              {@const n = count(a.id, t)}
              <td>
                {#if n}
                  <button type="button" class="cell" data-cell="{a.id}:{t}" aria-pressed={selected?.a === a.id && selected?.t === t} style="--n:{Math.min(n, 4)}" onclick={() => onCell(a.id, t)}>{n}</button>
                {:else}<span class="cell zero">0</span>{/if}
              </td>
            {/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
<p class="matrix-note">「非候選人」是政黨、政府或其他不在名單上的對象。</p>
