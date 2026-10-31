<script lang="ts">
  import { goto } from '$app/navigation';
  import { app } from '../client/app.svelte.ts';
  import { KIND_LABEL, STAGE_LABEL, STAGES, STATE_LABEL } from '../client/util.ts';

  const when = (t?: string) => (t ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chipTitle = (stage: string, st: any) => `${STAGE_LABEL[stage]}：${STATE_LABEL[st.status]}${st.error ? `（${st.error}）` : ''}`;

  let r = $derived(app.currentRun);
  let stage = $derived(app.nextStage(r));
  let st = $derived(stage && r ? r.stages[stage] : null);
</script>

<section class="runs" id="runs-panel" aria-labelledby="runs-title">
  <div class="runs-head">
    <h2 id="runs-title">分析紀錄</h2>
    <button class="btn ghost small" id="runs-refresh" type="button" onclick={() => app.loadRuns()}>重新整理</button>
  </div>
  <p class="hint">每次分析都存在專案的 <code>data/</code> 資料夾裡（逐字稿、講者切分、分類結果）。點一筆可以重新打開，失敗的步驟可以從那一步繼續。</p>
  <div id="runs" class="runs-list">
    {#if !app.runs.length}
      <p class="hint">還沒有分析紀錄。</p>
    {/if}
    {#each app.runs as run (run.id)}
      {#if run.unreadable}
        <div class="run-row unreadable" title={run.error || ''}><span class="run-title">讀不了的紀錄 {run.id.slice(0, 8)}</span><span></span><span></span></div>
      {:else}
        <button type="button" class="run-row" class:current={run.id === app.runId} data-run={run.id} title="{KIND_LABEL[run.source?.kind] || ''} {run.id}" onclick={() => goto(`/runs/${run.id}`)}>
          <span class="run-title">{run.source?.title || run.source?.url || KIND_LABEL[run.source?.kind] || '分析'}{#if run.candidates?.length}<span class="hint">　{run.candidates.join('、')}</span>{/if}</span>
          <span class="run-time">{when(run.createdAt)}</span>
          <span class="run-chips">
            {#each STAGES as s (s)}
              {@const cs = run.stages?.[s] ?? { status: 'pending' }}
              <span class="rs {cs.status}" title={chipTitle(s, cs)}><i></i>{STAGE_LABEL[s]}</span>
            {/each}
          </span>
        </button>
      {/if}
    {/each}
  </div>

  {#if r && stage && st}
    <div id="run-bar" class="run-bar">
      {#if st.status === 'running'}
        <span>目前這筆：{STAGE_LABEL[stage]}進行中…{#if stage === 'analysis' && app.analysisProgress?.total}（{app.analysisProgress.done} / {app.analysisProgress.total}）{/if}{#if stage === 'summary' && app.summaryProgress?.total}（{app.summaryProgress.done} / {app.summaryProgress.total} 位候選人）{/if}</span>
        {#if stage === 'analysis'}<button class="btn small ghost" id="cancel-analysis" type="button" onclick={() => app.cancelAnalysis()}>取消分析</button>{/if}
        {#if stage === 'summary'}<button class="btn small ghost" id="cancel-summary-bar" type="button" onclick={() => app.cancelSummary()}>取消摘要</button>{/if}
        {#if stage === 'transcript'}<button class="btn small ghost" id="cancel-transcript" type="button" onclick={() => app.cancelTranscription()}>取消轉錄</button>{/if}
      {:else if stage === 'analysis' && st.status === 'failed' && app.partial && app.labels.size}
        <span>目前這筆：分類中斷，已分析 {app.labels.size} / {app.analysisExpected()} 句（<span class="err">{st.error || ''}</span>）</span>
        <button class="btn primary small" id="continue-analysis" type="button" onclick={() => app.startAnalysis('continue')}>接續分析</button>
        <button class="btn small ghost" id="restart-analysis" type="button" onclick={() => app.startAnalysis('restart')}>從第 1 批重跑</button>
      {:else}
        <span>目前這筆：下一步是「{STAGE_LABEL[stage]}」{#if st.status === 'failed'}（失敗：<span class="err">{st.error || ''}</span>）{:else}（還沒做）{/if}</span>
        {#if !(stage === 'transcript' && r.source?.kind !== 'youtube')}
          <button class="btn primary small" id="resume" type="button" onclick={() => app.resume()}>從這一步繼續</button>
        {/if}
      {/if}
    </div>
  {/if}
</section>
