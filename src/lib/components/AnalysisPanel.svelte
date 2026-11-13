<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { exportData } from '../client/export.ts';
  import PublishControl from './PublishControl.svelte';
  import StepHead from './StepHead.svelte';

  // 第 4 步「逐句分類」：開始分析（中斷後接著做）／取消／下一步／重新分析（從第 1 批重跑）／只重做回應分析（分類留著），下載和發佈也在同一張卡片
  let st = $derived(app.currentRun?.stages?.analysis);
  let interrupted = $derived(st?.status === 'failed' && app.partial && app.labels.size > 0);
  let done = $derived(st?.status === 'done' && app.labels.size > 0 && !app.partial);
  let canStart = $derived(Boolean(app.analyzeInfo.items) && app.split.state === 'ok' && app.unitsDone);
</script>

<section class="step flush" id="step-analyze">
  <StepHead title={app.source?.title} name="逐句分類">
    {#snippet info()}
      <p id="analyze-info">{app.analyzeInfo.counts}{#if app.analyzeInfo.estimate}{done ? '重新分析' : '開始分析'}{app.analyzeInfo.estimate}{/if}</p>
      {#if app.canRedoReplies}<p id="replies-info">{app.repliesInfo}</p>{/if}
      {#if interrupted}
        {#if app.labelsComplete}
          <p class="muted" id="analysis-interrupted">回應分析中斷，分類都做完了（<span class="err">{st?.error || ''}</span>）。「開始分析」接著做沒做完的回應分析，「重新分析」從第 1 批重跑。</p>
        {:else}
          <p class="muted" id="analysis-interrupted">分類中斷，已分析 {app.labels.size} / {app.analysisExpected()} 句（<span class="err">{st?.error || ''}</span>）。「開始分析」接著做沒做完的，「重新分析」從第 1 批重跑。</p>
        {/if}
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if app.analyzing}
        {#if app.analysisProgress}
          {@const p = app.analysisProgress}
          <div class="progress" id="progress"><div class="bar"><i style="width:{p.total ? (p.done / p.total) * 100 : 0}%"></i></div><span>{p.text}</span></div>
        {/if}
        <button class="btn" id="cancel-analysis" type="button" onclick={() => app.cancelAnalysis()}>取消</button>
      {:else}
        {#if done}
          <button class="btn primary next" id="to-summary" type="button" onclick={() => app.setStep('summary')}>下一步</button>
        {:else}
          <button class="btn primary" id="analyze" type="button" disabled={!canStart} onclick={() => app.startAnalysis(interrupted ? 'continue' : 'restart')}>開始分析</button>
        {/if}
        {#if done || interrupted}
          <button class="btn" id="redo-analysis" type="button" disabled={!canStart} onclick={() => app.askRedo('analysis')}>重新分析</button>
        {/if}
        {#if app.canRedoReplies}
          <button class="btn" id="redo-replies" type="button" disabled={!canStart} onclick={() => app.startAnalysis('replies')}>只重做回應分析</button>
        {/if}
        {#if app.labels.size}
          <button class="btn" type="button" data-export="csv" onclick={() => exportData(app, 'csv')}>下載 CSV</button>
          <button class="btn" type="button" data-export="json" onclick={() => exportData(app, 'json')}>下載 JSON</button>
          <PublishControl />
        {/if}
      {/if}
    {/snippet}
    {#snippet notes()}
      {#if app.repliesStale}<p class="muted" id="replies-stale">段落在回應分析之後改過了：回應連結、回答判斷和追問還是用舊的段落做的。按「只重做回應分析」更新（分類和你的修正都會留著）。</p>{/if}
      {#if !app.unitsDone && !app.analyzing}<p class="muted" id="analyze-needs-units">要先完成「切分單位」。<button class="btn small" type="button" id="go-units" onclick={() => app.setStep('units')}>前往切分單位</button></p>{/if}
      {#if app.publishAsk}
        <div class="confirm" id="publish-ask" role="alertdialog" aria-label="發佈到公開網站">
          <span>發佈後，這筆分析的句子、分類和政見摘要會複製到 examples 資料夾；把資料夾提交並部署後，任何人都看得到。要發佈嗎？</span>
          <button class="btn primary small" id="publish-ok" type="button" onclick={() => app.publishNow()}>發佈</button>
          <button class="btn small" id="publish-no" type="button" onclick={() => app.cancelPublish()}>取消</button>
        </div>
      {/if}
      {#if app.publishError}<p class="status error" id="publish-error" role="alert">{app.publishError}</p>{/if}
      <p class="status error" id="analyze-error" role="alert">{app.analyzeError}</p>
    {/snippet}
  </StepHead>
</section>
