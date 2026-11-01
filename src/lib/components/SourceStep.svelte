<script lang="ts">
  import { app } from "../client/app.svelte.ts";
  import { progressText, VIA_LABEL } from "../client/util.ts";
  import { parseVideoId } from "../shared/youtube.ts";
  import CandidateEditor from "./CandidateEditor.svelte";
  import EditConfirm from "./EditConfirm.svelte";
  import SavedCandidates from "./SavedCandidates.svelte";
  import Thumb from "./Thumb.svelte";

  // 第 1 步「影片來源」。新分析頁（還沒有紀錄）：確認候選人、貼對照逐字稿、開始轉錄；
  // 一筆分析：唯讀的來源資料，加上轉錄的進度、失敗原因和「從這一步繼續」
  let isNew = $derived(app.view === "new");
  let run = $derived(app.currentRun);
  let st = $derived(run?.stages?.transcript);
  let videoId = $derived(
    isNew
      ? parseVideoId(app.url)
      : (run?.source?.videoId ?? app.source?.videoId),
  );
  let status = $derived(
    app.transcribing ? progressText(app.transcribing.progress) : app.loadStatus,
  );
  let busy = $derived(app.finding || app.loading || Boolean(app.transcribing));
  let via = $derived(app.source?.via ? VIA_LABEL[app.source.via] : "");
  // 轉錄進行中（或剛要開始）：候選人和對照逐字稿都不能改
  let locked = $derived(
    st?.status === "running" || Boolean(app.transcribing) || app.loading,
  );
  const shortUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "");
</script>

<section class="step" id="step-source">
  <a class="back" href="/"
    ><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"
      ><path
        d="M9 3L5 7l4 4"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      /></svg
    >回到首頁</a
  >
  <h1 style="margin-top: 12px">影片來源</h1>
  {#if isNew && status}
    <p
      class="pill-note"
      class:error={app.loadError && !app.transcribing}
      class:busy
      id="load-status"
      role="status"
    >
      {status}
    </p>
  {/if}

  <div class="src-layout">
    <aside class="video-card">
      <Thumb {videoId} />
      <div class="video-card-body">
        {#if isNew}
          <p class="vc-title">{app.newTitle || shortUrl(app.url)}</p>
          {#if app.newTitle}<p class="vc-url">{shortUrl(app.url)}</p>{/if}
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
              disabled={app.finding}
              onclick={() => app.findCandidates()}>再找一次</button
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
        <div class="actions">
          <button
            class="btn primary big"
            id="load"
            type="button"
            hidden={!app.pre || app.finding}
            disabled={app.loading || Boolean(app.transcribing)}
            onclick={() => app.load()}>開始轉錄</button
          >
          {#if app.transcribing}
            <button
              class="btn small"
              id="cancel-transcribe"
              type="button"
              onclick={() => app.cancelTranscription()}>取消轉錄</button
            >
          {/if}
        </div>
      </div>
    {:else}
      <div class="src-fields">
        {#if app.showSteps && app.split.state === "ok"}<EditConfirm />{/if}
        <!-- 候選人和對照逐字稿：轉錄進行中也留著，只是不能改 -->
        {#if app.candidates.length || (app.showSteps && app.split.state === "ok")}<SavedCandidates
          />{/if}
        {#if run?.source?.kind === "youtube"}
          <section class="card" aria-labelledby="h-ref">
            <h2 id="h-ref">
              對照逐字稿<span class="opt">（可不填）</span>
            </h2>
            <p class="sub">
              支援SRT、VTT、「[mm:ss] 文字」及純文字；改了要按步驟列的「重做」才會用到
            </p>
            <textarea
              id="reference"
              aria-label="對照逐字稿"
              rows="4"
              placeholder="輸入逐字稿..."
              disabled={locked}
              bind:value={app.reference}
            ></textarea>
          </section>
        {/if}
        <section class="card">
          {#if st?.status === "running" || app.transcribing}
            <p id="source-status">{progressText(app.transcribing?.progress)}</p>
            <div class="actions">
              <button
                class="btn small"
                id="cancel-transcribe"
                type="button"
                onclick={() => app.cancelTranscription()}>取消轉錄</button
              >
            </div>
          {:else if st?.status === "failed"}
            <p class="status error" id="source-status">
              轉錄失敗：{st.error || ""}
            </p>
            {#if run?.source?.kind === "youtube"}<div
                class="actions"
                style="margin-top: 16px"
              >
                <button
                  class="btn primary"
                  id="resume"
                  type="button"
                  onclick={() => app.resume()}>從這一步繼續</button
                >
              </div>{/if}
          {:else if st?.status === "done"}
            <p id="source-meta" class="muted">
              {[app.source?.title, via, `${app.cues.length} 段`]
                .filter(Boolean)
                .join("，")}
            </p>
            <div class="actions" style="margin-top: 16px">
              <button
                class="btn primary"
                id="next-speakers"
                type="button"
                onclick={() => app.setStep("speakers")}
                >下一步：發言者分段</button
              >
            </div>
          {:else}
            <p id="source-status">還沒轉錄。</p>
            {#if run?.source?.kind === "youtube"}<div
                class="actions"
                style="margin-top: 16px"
              >
                <button
                  class="btn primary"
                  id="resume"
                  type="button"
                  onclick={() => app.resume()}>從這一步繼續</button
                >
              </div>{/if}
          {/if}
        </section>
      </div>
    {/if}
  </div>
</section>
