<script lang="ts">
  import { goto } from '$app/navigation';
  import { getApp } from '#lib/client/context.ts';
  import { parseVideoId } from '#lib/shared/youtube.ts';
  const app = getApp();

  let url = $state('');
  let error = $state('');

  // 網址通過檢查才換頁：換到 /new?url=…，在那裡找候選人、開始轉錄。不通過就留在首頁說明原因
  function submit(e: SubmitEvent) {
    e.preventDefault();
    const value = url.trim();
    if (!value) return void (error = '請先貼上 YouTube 影片網址');
    if (!parseVideoId(value)) return void (error = '這不是 YouTube 影片網址，請再確認');
    error = '';
    void goto(`/new?url=${encodeURIComponent(value)}`);
  }
</script>

<section class="hero">
  <h1>政見發表會逐句分析</h1>
  <p class="lede">一個網址，一份簡潔的報告</p>
  <form class="home-form" id="home-form" onsubmit={submit} novalidate>
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M9.2 12.8a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.7l-1 1M12.8 9.2a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.7l1-1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
    <input id="yt-url" type="url" aria-label="YouTube 影片網址" placeholder="貼上 YouTube 影片網址" autocomplete="off" bind:value={url} oninput={() => (error = '')} />
    <button class="btn primary" id="start" type="submit">開始分析</button>
  </form>
  <p class="status error" id="home-error" role="alert">{error || (app.newRun.loadError ? app.newRun.loadStatus : '')}</p>
  <p class="home-links">想先看看？<button class="link" id="load-sample" type="button" disabled={app.newRun.loading} onclick={() => app.newRun.loadSample()}>用範例資料試試</button></p>
</section>
