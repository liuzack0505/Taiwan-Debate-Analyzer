<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../client/app.svelte.ts';
  import { exportData } from '../client/export.ts';
  import PolicySummary from './PolicySummary.svelte';
  import SentenceList from './SentenceList.svelte';
  import Stats from './Stats.svelte';

  let low = $derived(app.config?.lowConfidence ?? 0.5);
  let lowCount = $derived([...app.labels.values()].filter((l) => l.functionConfidence < low).length);
  let section = $state<HTMLElement>();
  // 分析剛做完：捲到結果
  $effect(() => {
    if (app.scrollToResults) tick().then(() => section?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  });
</script>

<section class="step" id="step-results" bind:this={section}>
  <div class="step-num" aria-hidden="true">4</div>
  <div class="step-body" id="results">
    <h2>分析結果</h2>
    {#if app.stale}
      <div class="stale">講者切分在分析後有更動，下面是舊的結果。<button class="btn small ghost" type="button" data-rerun onclick={() => app.startAnalysis('restart')}>重新分析</button></div>
    {/if}
    {#if app.partial}
      <div class="stale">
        分析還沒完成：已分析 {app.labels.size} / {app.analysisExpected()} 句，下面是目前的部分結果。<button class="btn small primary" type="button" data-continue onclick={() => app.startAnalysis('continue')}>接續分析</button><button
          class="btn small ghost"
          type="button"
          data-restart
          onclick={() => app.startAnalysis('restart')}>從第 1 批重跑</button
        >
      </div>
    {/if}
    <p class="hint">
      {[
        app.meta?.mode === 'mock' ? '模擬模式：用關鍵字粗略分類，只用來測試介面，設定 TYPESAFE_API_KEY 後才會呼叫 Jev' : `模型 ${app.meta?.model || ''}`,
        lowCount ? `有 ${lowCount} 句信心低於 ${Math.round(low * 100)}%，建議在逐句清單複查` : '',
      ]
        .filter(Boolean)
        .join('。')}。
    </p>

    <Stats sentences={app.sentences} labels={app.labels} eff={app.eff} links={app.links} cands={app.cands} who={app.who} L={app.L} activeCand={app.activeCand} onSeek={(t) => app.seek(t)} />

    <PolicySummary
      summary={app.summary}
      stale={app.summaryStale}
      cands={app.cands}
      sentences={app.sentences}
      canStart={app.canSummarize}
      running={app.summaryRunning}
      progress={app.summaryProgress}
      error={app.summaryError}
      failed={app.currentRun?.stages?.summary?.status === 'failed'}
      onStart={(mode) => app.startSummary(mode)}
      onCancel={() => app.cancelSummary()}
      onSeek={(t) => app.seek(t)}
    />

    <SentenceList
      sentences={app.sentences}
      labels={app.labels}
      eff={app.eff}
      overrides={app.overrides}
      links={app.links}
      cands={app.cands}
      who={app.who}
      L={app.L}
      {low}
      editable
      bind:filter={app.filter}
      onSeek={(t) => app.seek(t)}
      onOverride={(id, fn) => app.setOverride(id, fn)}
    />

    <div class="exports">
      <button class="btn ghost" type="button" data-export="csv" onclick={() => exportData(app, 'csv')}>下載 CSV</button>
      <button class="btn ghost" type="button" data-export="json" onclick={() => exportData(app, 'json')}>下載 JSON</button>
    </div>
  </div>
</section>
