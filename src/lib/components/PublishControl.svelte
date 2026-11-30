<script lang="ts">
  import { getApp } from '#lib/client/context.ts';
  const app = getApp();

  // 發佈到公開網站：只在分析做完時出現。三種狀態：沒發佈（發佈）、已發佈（日期、取消發佈）、發佈後有改動（重新發佈、取消發佈）
  let analysis = $derived(app.currentRun?.stages?.analysis?.status);
  let summary = $derived(app.currentRun?.stages?.summary?.status);
  // 這一筆打開、分析狀態、摘要狀態、手動改類別存好，狀態都要重新問伺服器
  $effect(() => {
    void [app.runId, analysis, summary, app.results.overridesSaved, app.results.partial];
    void app.refreshPublish();
  });
  const day = (t?: string) => (t ? new Date(t).toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric' }) : '');
</script>

{#if app.publish}
  <div class="publish" id="publish-control">
    {#if app.publish.state === 'current'}
      <span class="muted" id="publish-state">已發佈 · {day(app.publish.publishedAt)}</span>
    {:else if app.publish.state === 'changed'}
      <span class="muted" id="publish-state">已發佈的版本不是最新的</span>
    {/if}
    {#if app.publish.state !== 'current'}
      <button class="btn outline" id="publish" type="button" disabled={app.publishBusy} onclick={() => app.askPublish()}>{app.publish.state === 'changed' ? '重新發佈' : '發佈到公開網站'}</button>
    {/if}
    {#if app.publish.state !== 'none'}
      <button class="btn" id="unpublish" type="button" disabled={app.publishBusy} onclick={() => app.unpublish()}>取消發佈</button>
    {/if}
  </div>
{/if}
