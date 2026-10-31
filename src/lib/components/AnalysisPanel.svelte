<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { exportData } from '../client/export.ts';

  // 第 3 步「逐句分類」：開始、進度，以及失敗或中斷之後的接續、重跑和取消
  let st = $derived(app.currentRun?.stages?.analysis);
  let interrupted = $derived(st?.status === 'failed' && app.partial && app.labels.size > 0);
</script>

<section class="step flush" id="step-analyze">
  <div class="step-head">
    <div>
      <p class="crumb">{app.source?.title || ''}</p>
      <h1>逐句分類</h1>
    </div>
    {#if app.labels.size}
      <div class="row">
        <button class="btn" type="button" data-export="csv" onclick={() => exportData(app, 'csv')}>下載 CSV</button>
        <button class="btn" type="button" data-export="json" onclick={() => exportData(app, 'json')}>下載 JSON</button>
      </div>
    {/if}
  </div>
  <div class="card" style="margin-top: 32px">
    <p id="analyze-info" style="margin: 0 0 20px">{app.analyzeInfo.text}</p>
    <div class="actions">
      <button class="btn primary big" id="analyze" type="button" disabled={!app.analyzeInfo.items || app.split.state !== 'ok' || app.analyzing} onclick={() => app.startAnalysis('restart')}>開始分析</button>
      {#if app.analyzing}
        <button class="btn small" id="cancel-analysis" type="button" onclick={() => app.cancelAnalysis()}>取消分析</button>
      {/if}
      {#if app.analysisProgress}
        {@const p = app.analysisProgress}
        <div class="progress" id="progress"><div class="bar"><i style="width:{p.total ? (p.done / p.total) * 100 : 0}%"></i></div><span>{p.text}</span></div>
      {/if}
    </div>
    {#if interrupted}
      <div class="confirm" id="analysis-interrupted">
        <span>分類中斷，已分析 {app.labels.size} / {app.analysisExpected()} 句（<span class="err">{st?.error || ''}</span>）</span>
        <button class="btn primary small" id="continue-analysis" type="button" onclick={() => app.startAnalysis('continue')}>接續分析</button>
        <button class="btn small" id="restart-analysis" type="button" onclick={() => app.startAnalysis('restart')}>從第 1 批重跑</button>
      </div>
    {/if}
    <p class="status error" id="analyze-error" role="alert">{app.analyzeError}</p>
  </div>
</section>
