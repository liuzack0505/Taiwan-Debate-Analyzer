<script lang="ts">
  import { getApp } from '../../context.ts';
  import PolicySummary from '../../shared/components/PolicySummary.svelte';
  import StepHead from '../frame/StepHead.svelte';
  import StepProgress from '../frame/StepProgress.svelte';
  const app = getApp();

  let failed = $derived(app.currentRun?.stages?.summary?.status === 'failed');
  let hasResult = $derived(Boolean(app.results.summary?.candidates.length));
  let partly = $derived(failed && hasResult);
  const job = app.jobs.summary;
</script>

<section class="step flush" id="step-summary-head">
  <StepHead title={app.source?.title} name="政見摘要">
    {#snippet info()}
      <p id="summary-info">{app.summaryInfo.counts}{hasResult ? '重新產生' : '產生結論'}{app.summaryInfo.estimate}</p>
    {/snippet}
    {#snippet actions()}
      {#if job.running}
        <StepProgress {job} id="summary-progress" cancelId="cancel-summary" />
      {:else}
        {#if !hasResult || partly}
          <button class="btn primary" id="start-summary" type="button" disabled={!app.canSummarize} onclick={() => job.start({ mode: partly ? 'continue' : 'restart' })}>產生結論</button>
        {/if}
        {#if hasResult && app.runId}
          <a class="btn primary next" id="open-explore" href="/runs/{app.runId}/explore">探索</a>
        {/if}
        {#if hasResult}
          <button class="btn" id="redo-summary" type="button" disabled={!app.canSummarize} onclick={() => app.askRedo('summary')}>重新產生</button>
        {/if}
      {/if}
    {/snippet}
    {#snippet notes()}
      {#if job.error && !job.running}<p class="status error" id="summary-error">{job.error}</p>{/if}
    {/snippet}
  </StepHead>
</section>

<div class="results" id="step-summary">
  <PolicySummary
    page
    headless
    analysis={app.analysis}
    stale={app.results.summaryStale}
    onSeek={(t) => app.seek(t)}
  />
</div>
