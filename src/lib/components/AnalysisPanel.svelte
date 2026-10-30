<script lang="ts">
  import { app } from '../client/app.svelte.ts';
</script>

<section class="step" id="step-analyze">
  <div class="step-num" aria-hidden="true">3</div>
  <div class="step-body">
    <h2>逐句分類</h2>
    <p id="analyze-info">{app.analyzeInfo.text}</p>
    <div class="actions">
      <button class="btn primary" id="analyze" type="button" disabled={!app.analyzeInfo.items || app.split.state !== 'ok' || app.analyzing} onclick={() => app.startAnalysis('restart')}>開始分析</button>
      {#if app.analysisProgress}
        {@const p = app.analysisProgress}
        <div class="progress" id="progress"><div class="bar"><i style="width:{p.total ? (p.done / p.total) * 100 : 0}%"></i></div><span>{p.text}</span></div>
      {/if}
    </div>
    <p class="status error" id="analyze-error" role="alert">{app.analyzeError}</p>
  </div>
</section>
