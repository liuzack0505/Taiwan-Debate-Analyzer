<script lang="ts">
  import { getApp } from "../../../context.ts";
  import { VIA_LABEL } from "../../../util.ts";
  import { parseVideoId } from "#lib/rule/youtube.ts";
  import CandidateEditor from "./CandidateEditor.svelte";
  import EditConfirm from "../../speakers/components/EditConfirm.svelte";
  import SavedCandidates from "./SavedCandidates.svelte";
  import Thumb from "./Thumb.svelte";
  import StepHead from "../../frame/StepHead.svelte";
  import { fmtTime } from "#lib/rule/segment.ts";
  import { formatUsd, TRANSCRIBE_USD_PER_HOUR, transcriptionCost } from "#lib/rule/estimates.ts";
  const app = getApp();
  const job = app.jobs.transcript;

  // 第 1 步「影片來源」。新分析頁（還沒有紀錄）：確認候選人、貼對照逐字稿、開始轉錄；
  // 一筆分析：唯讀的來源資料；最上面的卡片是轉錄的狀態和按鈕（開始轉錄／取消／下一步／重新轉錄）
  let isNew = $derived(app.view === "new");
  let run = $derived(app.currentRun);
  let st = $derived(run?.stages?.transcript);
  let videoId = $derived(
    isNew
      ? parseVideoId(app.newRun.url)
      : (run?.source?.videoId ?? app.source?.videoId),
  );
  let status = $derived(
    job.running ? job.progressText : app.newRun.loadStatus,
  );
  let busy = $derived(app.newRun.finding || app.newRun.loading || job.running);
  let via = $derived(app.source?.via ? VIA_LABEL[app.source.via] : "");
  // 轉錄進行中（或剛要開始）：候選人和對照逐字稿都不能改
  let locked = $derived(
    job.running || app.newRun.loading,
  );
  // 轉錄好的長度（最後一段的結束時間）和雲端語音辨識的花費（只有用雲端辨識時才算）
  let length = $derived(app.assignment.cues.at(-1)?.end ?? 0);
  let cost = $derived(app.source?.via?.startsWith("cloud") && length ? transcriptionCost(length) : null);
  const shortUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "");
</script>

<section class="step" id="step-source">
  <StepHead title={isNew ? app.newRun.newTitle || shortUrl(app.newRun.url) : run?.source?.title || run?.source?.url} name="影片來源">
    {#snippet info()}
      {#if isNew}
        {#if status}
          <p class="pill-note" class:error={app.newRun.loadError && !job.running} class:busy id="load-status" role="status">{status}</p>
        {:else}
          <p id="source-status">確認候選人後開始轉錄。開始轉錄約 {formatUsd(TRANSCRIBE_USD_PER_HOUR)}／音訊小時。</p>
        {/if}
      {:else if job.running}
        <p id="source-status">{job.progressText}</p>
      {:else if st?.status === "failed"}
        <p class="status error" id="source-status">轉錄失敗：{st.error || ""}</p>
      {:else if st?.status === "done"}
        <p id="source-meta">{[via, `${app.assignment.cues.length} 段`, length ? `長 ${fmtTime(length)}` : ""].filter(Boolean).join("，")}。{#if cost !== null && run?.source?.kind === "youtube"}重新轉錄約 {formatUsd(cost)}。{/if}</p>
      {:else}
        <p id="source-status">還沒轉錄。開始轉錄約 {formatUsd(TRANSCRIBE_USD_PER_HOUR)}／音訊小時。</p>
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if isNew}
        {#if job.running}
          <button class="btn" id="cancel-transcribe" type="button" onclick={() => job.cancel()}>取消</button>
        {:else}
          <button class="btn primary" id="load" type="button" hidden={!app.newRun.pre || app.newRun.finding} disabled={app.newRun.loading} onclick={() => app.newRun.load()}>開始轉錄</button>
        {/if}
      {:else if job.running}
        <button class="btn" id="cancel-transcribe" type="button" onclick={() => job.cancel()}>取消</button>
      {:else if st?.status === "done"}
        <button class="btn primary next" id="next-speakers" type="button" onclick={() => app.setStep("speakers")}>下一步</button>
        {#if run?.source?.kind === "youtube"}<button class="btn" id="redo-source" type="button" disabled={Boolean(app.busy)} onclick={() => app.askRedo("source")}>重新轉錄</button>{/if}
      {:else if run?.source?.kind === "youtube"}
        <button class="btn primary" id="resume" type="button" onclick={() => app.resume()}>開始轉錄</button>
      {/if}
    {/snippet}
  </StepHead>

  <div class="src-layout">
    <aside class="video-card">
      <Thumb {videoId} />
      <div class="video-card-body">
        {#if isNew}
          <p class="vc-title">{app.newRun.newTitle || shortUrl(app.newRun.url)}</p>
          {#if app.newRun.newTitle}<p class="vc-url">{shortUrl(app.newRun.url)}</p>{/if}
          <a class="btn small" href="/">換一個網址</a>
        {:else}
          <p class="vc-title">
            {run?.source?.title || run?.source?.url || "分析"}
          </p>
          {#if run?.source?.url}<p class="vc-url">
              {shortUrl(run.source.url)}
            </p>{/if}
        {/if}
      </div>
    </aside>

    {#if isNew}
      <div class="src-fields">
        <section class="card" aria-labelledby="h-cands">
          <div class="card-head">
            <h2 id="h-cands">候選人</h2>
            <button
              class="btn small"
              id="find-cands"
              type="button"
              disabled={app.newRun.finding}
              onclick={() => app.newRun.findCandidates()}>再找一次</button
            >
          </div>
          <CandidateEditor />
        </section>
        <section class="card" aria-labelledby="h-ref">
          <h2 id="h-ref">對照逐字稿<span class="opt">（可不填）</span></h2>
          <p class="sub">支援SRT、VTT、「[mm:ss] 文字」及純文字</p>
          <textarea
            id="reference"
            aria-label="對照逐字稿"
            rows="4"
            placeholder="輸入逐字稿..."
            bind:value={app.reference}></textarea>
        </section>
      </div>
    {:else}
      <div class="src-fields">
        {#if app.showSteps && app.assignment.split.state === "ok"}<EditConfirm />{/if}
        <!-- 候選人和對照逐字稿：轉錄進行中也留著，只是不能改 -->
        {#if app.assignment.candidates.length || (app.showSteps && app.assignment.split.state === "ok")}<SavedCandidates
          />{/if}
        {#if run?.source?.kind === "youtube"}
          <section class="card" aria-labelledby="h-ref">
            <h2 id="h-ref">
              對照逐字稿<span class="opt">（可不填）</span>
            </h2>
            <p class="sub">支援SRT、VTT、「[mm:ss] 文字」及純文字</p>
            <textarea
              id="reference"
              aria-label="對照逐字稿"
              rows="4"
              placeholder="輸入逐字稿..."
              disabled={locked}
              bind:value={app.reference}></textarea>
          </section>
        {/if}
      </div>
    {/if}
  </div>
</section>
