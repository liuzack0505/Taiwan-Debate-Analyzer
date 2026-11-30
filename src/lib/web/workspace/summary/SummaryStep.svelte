<script lang="ts">
  import { getApp } from '../../context.ts';
  import PolicySummary from '../../shared/components/PolicySummary.svelte';
  import StepHead from '../frame/StepHead.svelte';
  import StepProgress from '../frame/StepProgress.svelte';
  const app = getApp();

  // 第 5 步「政見摘要」：最上面和其他步驟一樣（影片標題、步驟名稱、說明和按鈕：產生結論／取消／探索／重新產生），下面是每位候選人的結果。
  // 做完之後，其他步驟放「下一步」的地方（卡片左邊）是「探索」：打開全螢幕的探索頁
  // 產生結論：沒做過就全部做；中斷或有候選人沒做成時，只做沒做完的。重新產生：全部重做（和步驟列的「重做」一樣先問）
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
