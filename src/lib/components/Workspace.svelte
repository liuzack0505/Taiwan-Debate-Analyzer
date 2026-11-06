<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import AnalysisPanel from './AnalysisPanel.svelte';
  import Results from './Results.svelte';
  import SourceStep from './SourceStep.svelte';
  import SummaryStep from './SummaryStep.svelte';
  import SpeakersStep from './SpeakersStep.svelte';
  import UnitsStep from './UnitsStep.svelte';
  import StepBanner from './StepBanner.svelte';

  let step = $derived(app.step);
  let isRun = $derived(app.view === 'run');
  let hasTranscript = $derived(app.showSteps);
  let hasResults = $derived(app.showResults && app.labels.size > 0);
</script>

{#if app.view !== 'home'}
  <StepBanner steps={app.steps} onPick={isRun ? (id) => app.setStep(id) : undefined} onRedo={isRun ? (id) => app.askRedo(id) : undefined} />
  {#if app.redoAsk}
    <div class="confirm" id="redo-ask" role="alertdialog" aria-label="重做這一步">
      <span>{app.redoAsk.text}</span>
      <button class="btn primary small" id="redo-ok" type="button" onclick={() => app.confirmRedo()}>繼續</button>
      <button class="btn small" id="redo-no" type="button" onclick={() => app.cancelRedo()}>取消</button>
    </div>
  {/if}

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
