<script lang="ts">
  import { getApp } from '../../../context.ts';
  import { exportData } from '../utils/export.ts';
  import PublishControl from './PublishControl.svelte';
  import StepHead from '../../frame/StepHead.svelte';
  import StepProgress from '../../frame/StepProgress.svelte';
  const app = getApp();
  const job = app.jobs.analysis;

  let st = $derived(app.currentRun?.stages?.analysis);
  let failedTurns = $derived(
    (app.results.meta?.exchangeFailed ?? []) as { turn: number; speaker: string; units: string[] }[],
  );
  const nameOf = (id: string) => app.who(id).displayName;
  let interrupted = $derived(st?.status === 'failed' && app.results.partial && app.results.labels.size > 0);
  let done = $derived(st?.status === 'done' && app.results.labels.size > 0 && !app.results.partial);
  let canStart = $derived(Boolean(app.analyzeInfo.items) && app.assignment.split.state === 'ok' && app.unitsDone);
  let noKey = $derived(app.classifier === 'none');
  let canClassify = $derived(canStart && !(noKey && !(interrupted && app.results.labelsComplete)));
</script>

<section class="step flush" id="step-analyze">
  <StepHead title={app.source?.title} name="逐句分類">
    {#snippet info()}
      <p id="analyze-info">{app.analyzeInfo.counts}{#if app.analyzeInfo.estimate}{done ? '重新分析' : '開始分析'}{app.analyzeInfo.estimate}{/if}</p>
      {#if app.canRedoExchanges && app.redoExchangesInfo}<p id="redo-exchanges-info">{app.redoExchangesInfo}</p>{/if}
      {#if app.results.meta?.mode === 'mock' && app.results.labels.size}<p class="muted" id="mock-labels">這份結果的類別是模擬的（沒有用 Jev 分類），只用來看畫面，不代表真正的分類。</p>{/if}
      {#if failedTurns.length && !job.running}
        <p class="muted" id="exchange-failed">有 {failedTurns.length} 輪的交鋒沒有找完整（{failedTurns.map((f) => `第 ${f.turn} 輪，${nameOf(f.speaker)}，${f.units.length} 個單位`).join('；')}）：模型的回答沒有通過檢查，這些單位不在任何交鋒裡。可以按「只重做交鋒分析」再試一次。</p>
      {/if}
      {#if interrupted}
        {#if app.results.labelsComplete}
          <p class="muted" id="analysis-interrupted">回應分析中斷，分類都做完了（<span class="err">{st?.error || ''}</span>）。「開始分析」接著做沒做完的回應分析，「重新分析」從第 1 批重跑。</p>
        {:else}
          <p class="muted" id="analysis-interrupted">分類中斷，已分析 {app.results.labels.size} / {app.analysisExpected()} 句（<span class="err">{st?.error || ''}</span>）。「開始分析」接著做沒做完的，「重新分析」從第 1 批重跑。</p>
        {/if}
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if job.running}
        <StepProgress {job} id="progress" cancelId="cancel-analysis" bar />
      {:else}
        {#if done}
          <button class="btn primary next" id="to-summary" type="button" onclick={() => app.setStep('summary')}>下一步</button>
        {:else}
          <button class="btn primary" id="analyze" type="button" disabled={!canClassify} onclick={() => job.start({ mode: interrupted ? 'continue' : 'restart' })}>開始分析</button>
        {/if}
        {#if done || interrupted}
          <button class="btn" id="redo-analysis" type="button" disabled={!canStart || noKey} onclick={() => app.askRedo('analysis')}>重新分析</button>
        {/if}
        {#if app.canRedoExchanges}
          <button class="btn" id="redo-exchanges" type="button" disabled={!canStart} onclick={() => job.start({ mode: 'exchanges' })}>只重做交鋒分析</button>
        {/if}
        {#if app.results.labels.size}
          <button class="btn" type="button" data-export="csv" onclick={() => exportData(app, 'csv')}>下載 CSV</button>
          <button class="btn" type="button" data-export="json" onclick={() => exportData(app, 'json')}>下載 JSON</button>
          <PublishControl />
        {/if}
      {/if}
    {/snippet}
    {#snippet notes()}
      {#if noKey && !job.running}<p class="muted" id="analyze-needs-key">還沒有設定 Jev 金鑰（TYPESAFE_API_KEY），不能做逐句分類。請到「設定」頁填入金鑰。</p>{/if}
      {#if !app.unitsDone && !job.running}<p class="muted" id="analyze-needs-units">要先完成「切分單位」。<button class="btn small" type="button" id="go-units" onclick={() => app.setStep('units')}>前往切分單位</button></p>{/if}
      {#if app.publishAsk}
        <div class="confirm" id="publish-ask" role="alertdialog" aria-label="發佈到公開網站">
          <span>發佈後，這筆分析的句子、分類和政見摘要會複製到 examples 資料夾；把資料夾提交並部署後，任何人都看得到。要發佈嗎？</span>
          <button class="btn primary small" id="publish-ok" type="button" onclick={() => app.publishNow()}>發佈</button>
          <button class="btn small" id="publish-no" type="button" onclick={() => app.cancelPublish()}>取消</button>
        </div>
      {/if}
      {#if app.publishError}<p class="status error" id="publish-error" role="alert">{app.publishError}</p>{/if}
      <p class="status error" id="analyze-error" role="alert">{job.error}</p>
    {/snippet}
  </StepHead>
</section>
