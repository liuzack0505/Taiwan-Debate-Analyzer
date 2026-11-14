<script lang="ts">
  import { ANSWERED_OPTIONS } from '../shared/label-edits.ts';
  import { IMPLICIT_NOTE, VERDICT_ICONS } from '../shared/labels.ts';

  // 回答判斷三個圖示的說明，和「隱含」是什麼意思
  let { L }: { L: (kind: string, key: string) => string } = $props();
</script>

<p class="vd-legend" id="verdict-legend">
  {#each ANSWERED_OPTIONS as a (a)}<span class="lg"><i class="vd-ico" data-answered={a} aria-hidden="true">{VERDICT_ICONS[a]}</i>{L('answered', a)}</span>{/each}
  <span class="lg-note">{IMPLICIT_NOTE}</span>
</p>

<style>
  .vd-legend { margin: 10px 4px 6px; display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: 12px; color: var(--muted); }
  .vd-legend .lg { display: inline-flex; align-items: center; gap: 4px; color: var(--ink); }
  .vd-legend .vd-ico { line-height: 1; }
  .vd-legend .lg-note { flex-basis: 100%; }
</style>
