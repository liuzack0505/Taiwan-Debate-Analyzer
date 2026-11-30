<script lang="ts">
  import { getApp } from '../../context.ts';
  import AnalysisPanel from '../analysis/components/AnalysisPanel.svelte';
  import Results from '../analysis/components/Results.svelte';
  import SourceStep from '../source/components/SourceStep.svelte';
  import SummaryStep from '../summary/SummaryStep.svelte';
  import SpeakersStep from '../speakers/components/SpeakersStep.svelte';
  import UnitsStep from '../units/UnitsStep.svelte';
  import StepBanner from './StepBanner.svelte';
  import { collectionOf, UNSORTED, UNSORTED_NAME } from '#lib/rule/collections.ts';
  const app = getApp();

  let step = $derived(app.step);
  let isRun = $derived(app.view === 'run');
  let hasTranscript = $derived(app.showSteps);
  let hasResults = $derived(app.showResults && app.results.labels.size > 0);
  let home = $derived(app.runId ? collectionOf(app.catalog.collections, app.runId) : null); // 這筆分析所在的分區
</script>

{#if app.view === 'new' || app.view === 'run'}
  {#if isRun}
    <a class="coll-back" id="collection-back" href="/?collection={encodeURIComponent(home?.id ?? UNSORTED)}">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 3L5 7l4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>{home?.name ?? UNSORTED_NAME}
    </a>
  {/if}
  <StepBanner steps={app.steps} onPick={isRun ? (id) => app.setStep(id) : undefined} />

  {#snippet gate(text: string, to: 'source' | 'speakers' | 'units' | 'analysis', label: string)}
    <section class="step" id="step-gate">
      <div class="card"><p style="margin: 0 0 16px">{text}</p><div class="actions"><button class="btn primary" type="button" id="gate-go" onclick={() => app.setStep(to)}>{label}</button></div></div>
    </section>
  {/snippet}

  {#if step === 'source'}
    <SourceStep />
  {:else if step === 'speakers'}
    {#if hasTranscript}<SpeakersStep />{:else}{@render gate('還沒有逐字稿，先完成「影片來源」。', 'source', '前往影片來源')}{/if}
  {:else if step === 'units'}
    {#if hasTranscript}<UnitsStep />{:else}{@render gate('還沒有逐字稿，先完成「影片來源」。', 'source', '前往影片來源')}{/if}
  {:else if step === 'analysis'}
    {#if hasTranscript}<AnalysisPanel />{#if hasResults}<Results />{/if}{:else}{@render gate('還沒有逐字稿，先完成「影片來源」。', 'source', '前往影片來源')}{/if}
  {:else if hasResults}
    <SummaryStep />
  {:else}
    {@render gate('還沒有分析結果，先完成「逐句分類」。', 'analysis', '前往逐句分類')}
  {/if}
{/if}

<style>
  .coll-back { display: inline-flex; align-items: center; gap: 6px; margin: 20px 0 -8px; color: var(--muted); font-size: var(--fs-s); text-decoration: none; }
  .coll-back:hover { color: var(--ink); }
</style>
