<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { progressText } from '../client/util.ts';
  import CandidateEditor from './CandidateEditor.svelte';

  const LOAD_LABEL = { src: '開始轉錄', sample: '載入範例' };
  // 「影片網址」分頁要先找候選人、確認過才出現「開始轉錄」；範例資料一直有「載入範例」
  let loadHidden = $derived(app.tab === 'src' && !app.pre);
  let status = $derived(app.transcribing ? progressText(app.transcribing.progress) : app.loadStatus);
</script>

<section class="step" id="step-source">
  <div class="step-num" aria-hidden="true">1</div>
  <div class="step-body">
    <h2>影片來源</h2>
    <div class="tabs" role="tablist">
      <button role="tab" class="tab" data-tab="src" aria-selected={app.tab === 'src'} onclick={() => app.setTab('src')}>影片網址</button>
      <button role="tab" class="tab" data-tab="sample" aria-selected={app.tab === 'sample'} onclick={() => app.setTab('sample')}>範例資料</button>
    </div>
    <div class="panel" data-panel="src" hidden={app.tab !== 'src'}>
      <label class="field">
        <span>YouTube 影片網址</span>
        <input id="yt-url" type="url" placeholder="https://www.youtube.com/watch?v=…" autocomplete="off" value={app.url} oninput={(e) => app.setUrl(e.currentTarget.value)} />
      </label>
      <label class="field">
        <span>對照逐字稿（可不填）</span>
        <textarea id="reference" rows="6" placeholder="有逐字稿的話貼在這裡……" bind:value={app.reference}></textarea>
        <small class="hint">SRT、VTT、每行開頭有時間（[mm:ss]）或純文字都可以。有標點的話會用它的標點切句子，有時間的話會直接用它的時間；缺的部分用影片的語音補。</small>
      </label>
      <p class="hint">影片的音訊會送到外部的語音辨識服務（經由 OpenRouter）轉成文字。</p>
      <div class="actions">
        <button class="btn" id="find-cands" type="button" disabled={app.finding} onclick={() => app.findCandidates()}>找候選人</button>
      </div>
      <CandidateEditor />
    </div>
    <div class="panel" data-panel="sample" hidden={app.tab !== 'sample'}>
      <p class="hint">一場虛構的市長政見發表會，三位候選人、兩輪發言，用來試用完整流程。</p>
    </div>

    <div class="actions">
      <button class="btn primary" id="load" type="button" hidden={loadHidden} disabled={app.loading || Boolean(app.transcribing)} onclick={() => app.load()}>{LOAD_LABEL[app.tab]}</button>
      {#if app.transcribing}
        <button class="btn small ghost" id="cancel-transcribe" type="button" onclick={() => app.cancelTranscription()}>取消轉錄</button>
      {/if}
      <p class="status" class:error={app.loadError && !app.transcribing} id="load-status" role="status">{status}</p>
    </div>
  </div>
</section>
