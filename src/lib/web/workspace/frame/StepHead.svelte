<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../../context.ts';
  const app = getApp();

  let {
    title = '',
    name,
    info,
    actions,
    notes,
  }: { title?: string | null; name: string; info?: Snippet; actions?: Snippet; notes?: Snippet } = $props();
</script>

<div class="step-head">
  <div>
    <p class="crumb">{title || ''}</p>
    <h1>{name}</h1>
  </div>
</div>
<div class="card step-card">
  {#if info}<div class="step-info">{@render info()}</div>{/if}
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
  {#if notes}{@render notes()}{/if}
  {#if app.redoAsk}
    <div class="confirm" id="redo-ask" role="alertdialog" aria-label="重做這一步">
      <span>{app.redoAsk.text}</span>
      <button class="btn primary small" id="redo-ok" type="button" onclick={() => app.confirmRedo()}>繼續</button>
      <button class="btn small" id="redo-no" type="button" onclick={() => app.cancelRedo()}>取消</button>
    </div>
  {/if}
</div>
