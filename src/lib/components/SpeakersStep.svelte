<script lang="ts">
  import { tick } from "svelte";
  import { app } from "../client/app.svelte.ts";
  import { findCueIndex, fmtTime, turns } from "../shared/segment.ts";
  import EditConfirm from "./EditConfirm.svelte";
  import SectionBand from "./SectionBand.svelte";
  import Player from "./Player.svelte";
  import Transcript from "./Transcript.svelte";
  import TurnMenu from "./TurnMenu.svelte";

  // ---- 影片與逐字稿同步 ----
  let player = $state<Player>();
  let transcript = $state<Transcript>();
  let hasPlayer = $state(false); // 播放器可以同步（API 載好了）
  let current = $state(-1);
  let following = $state(true);
  let scrollNonce = $state(0);
  let unavailable = $state("");

  let videoId = $derived(app.source?.videoId);
  $effect(() => {
    void videoId;
    hasPlayer = false;
    current = -1;
    following = true;
    unavailable = "";
  });

  const onTime = (t: number) => {
    const i = findCueIndex(app.cues, t);
    if (i !== current) current = i;
  };
  function seekToCue(i: number) {
    if (!player?.ready()) return;
    following = true;
    player.seek(app.cues[i].start);
    current = i;
  }
  // 其他畫面（分析結果）按了時間會到這裡：跳到影片該處，並把那一句捲到中間
  async function showAt(t: number) {
    const i = findCueIndex(app.cues, t);
    if (i < 0) return;
    player?.seek(t);
    current = i;
    following = true;
    await tick();
    document
      .querySelector(`#transcript .line[data-i="${i}"]`)
      ?.scrollIntoView({ block: "center" });
  }
  $effect(() => {
    app.seek = (t: number) => {
      if (player?.seek(t) && videoId)
        document
          .querySelector("#player-wrap")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    return () => (app.seek = (t: number) => app.openAt(t));
  });
  $effect(() => {
    const t = app.pendingSeek;
    if (t === null || (videoId && !hasPlayer && !unavailable)) return; // 有影片就等播放器好了
    app.pendingSeek = null;
    void showAt(t);
  });

  // ---- 時間軸與各講者總時間 ----
  let ts = $derived(
    turns(
      app.cues,
      app.speakers,
      app.cues.map((c) => Boolean(c.trimmed)),
    ),
  );
  let total = $derived(app.cues.at(-1)?.end || 1);
  let suggestedAt = $derived(
    new Set(app.turnMarks.filter((m) => m.suggested).map((m) => m.cue)),
  );
  let time = $derived.by(() => {
    const out: Record<string, number> = {};
    for (const t of ts)
      out[t.speaker] =
        (out[t.speaker] || 0) + app.cues[t.to].end - app.cues[t.from].start;
    return out;
  });
  const skipWhy = (cue: { trimReason?: string } | undefined) =>
    cue?.trimReason && cue.trimReason !== "使用者標記略過"
      ? `：${cue.trimReason}`
      : "";
  async function jumpToTurn(from: number) {
    player?.seek(app.cues[from].start);
    await tick();
    transcript?.scrollToTurn(from);
  }
  // 段落列表點一行：影片跳到那裡，頁面捲到逐字稿那一句
  async function focusTurn(from: number) {
    player?.seek(app.cues[from].start);
    await tick();
    transcript?.focusLine(from);
  }

  let editable = $derived(app.canEditSpeakers);
  // 段落：每一輪有內容、沒略過的發言，讓使用者分類
  let sectionTurns = $derived(
    ts
      .filter(
        (t) =>
          !t.trimmed &&
          app.cues.slice(t.from, t.to + 1).some((c) => c.text.trim()),
      )
      .map((t) => ({
        from: t.from,
        to: t.to,
        label: app.who(t.speaker).label,
        color: app.who(t.speaker).color,
      })),
  );
  let spoke = $derived(new Set(app.speakers));

  // ---- 換人選單 ----
  let menuAt = $state<{ i: number; anchor: HTMLElement } | null>(null);
</script>

<section class="step" id="step-speakers">
  <div class="step-head">
    <div>
      <p class="crumb" id="source-meta">{app.source?.title || ""}</p>
      <h1>發言者分段</h1>
    </div>
    <div class="row">
      <span
        class="status ok"
        class:error={app.saveError}
        id="save-status"
        role="status">{app.saveStatus}</span
      >
      {#if editable}
        <button
          class="btn"
          id="suggest"
          type="button"
          title="用說話者辨識和講者模型，重新建議換人點、講者和段落種類；你標的換人點和選的種類都留著"
          onclick={() => app.suggest()}>重新建議講者</button
        >
      {/if}
    </div>
  </div>
  {#if app.split.state === "idle" || app.split.state === "error"}
    <div class="actions" style="margin-top: 20px">
      <button
        class="btn primary"
        id="resume"
        type="button"
        onclick={() => app.resume()}>從這一步繼續</button
      >
    </div>
  {/if}
  {#if app.split.state === "running" || app.split.state === "error" || app.warning}
    <p
      class="pill-note"
      class:error={app.split.state === "error"}
      class:busy={app.split.state === "running"}
      id="split-status"
      role="status"
    >
      {app.splitStatus}
    </p>
  {/if}
  <p class="muted" id="speakers-note" style="margin: 12px 0 0; font-size: 13px">
    {#if app.config?.speakers?.model}模型（{app.config.speakers
        .model}）將進行發言者標示及段落分類。
    {:else}無提供 OPENROUTER_API_KEY，需手動進行發言者標示及段落分類{/if}
  </p>
  <EditConfirm />

  <section class="card speaker-card" aria-label="候選人與發言時間軸">
    <div class="chips" id="cand-chips">
      {#each app.cands as c (c.id)}
        <span class="chip" class:silent={!spoke.has(c.id)}
          ><span class="b" style="--c:{c.color}">{c.short}</span>{c.name ||
            c.label}<span class="t">{fmtTime(time[c.id] || 0)}</span></span
        >
      {/each}
    </div>
    <div class="timeline" id="timeline" role="img" aria-label="發言時間軸">
      {#each ts as t (t.from)}
        {@const w = app.who(t.speaker)}
        {@const dur = Math.max(
          0.5,
          app.cues[t.to].end - app.cues[t.from].start,
        )}
        <button
          type="button"
          class={[
            w.mod ? "mod" : "",
            t.trimmed ? "trim" : "",
            suggestedAt.has(t.from) ? "suggested" : "",
          ]
            .join(" ")
            .trim()}
          style="--c:{w.color};flex:{(dur / total) * 1000}"
          data-from={t.from}
          title="{w.label} {fmtTime(app.cues[t.from].start)}–{fmtTime(
            app.cues[t.to].end,
          )}{t.trimmed ? `（略過${skipWhy(app.cues[t.from])}）` : ''}"
          onclick={() => jumpToTurn(t.from)}
          aria-label={w.label}
        ></button>
      {/each}
    </div>
    <div class="axis" aria-hidden="true">
      {#each [0, 1, 2, 3, 4, 5, 6] as k (k)}<span
          >{fmtTime((total * k) / 6)}</span
        >{/each}
    </div>
    {#if app.cues.length}
      <SectionBand
        cues={app.cues}
        turns={sectionTurns}
        saved={app.sections}
        {total}
        {editable}
        onChange={(sections) => app.setSections(sections)}
        onJump={focusTurn}
      />
    {/if}
  </section>

  <div class="speaker-cols">
    <aside class="speaker-side">
      {#if videoId}
        <div id="player-wrap">
          <Player
            bind:this={player}
            {videoId}
            {onTime}
            onReady={() => (hasPlayer = true)}
            onUnavailable={(why) => (unavailable = why)}
          />
        </div>
      {/if}
    </aside>

    <section class="transcript-card" aria-label="逐字稿">
      <div class="tc-head">
        <span>逐字稿 · {app.cues.length} 段 · 點文字換人，點時間跳到影片</span>
        {#if hasPlayer && !following}
          <button
            class="btn"
            id="follow"
            type="button"
            onclick={() => ((following = true), scrollNonce++)}>跟隨播放</button
          >
        {/if}
      </div>
      <Transcript
        bind:this={transcript}
        cues={app.cues}
        speakers={app.speakers}
        turnMarks={app.turnMarks}
        punct={app.marks}
        who={app.who}
        {editable}
        {current}
        {following}
        {scrollNonce}
        onSeek={seekToCue}
        onPick={(i, anchor) => (menuAt = { i, anchor })}
        onRemove={(i) => app.removeMark(i)}
        onMove={(from, to) => app.moveMark(from, to)}
        onUserScroll={() => hasPlayer && (following = false)}
      />
    </section>
  </div>

  <div class="step-foot">
    {#if app.unknownMarks}
      <p id="unknown-marks" class="status error" role="status">
        還有 {app.unknownMarks} 個換人點不知道是誰（標著「選擇講者」），選好講者才能切分單位。
      </p>
    {:else}
      <p id="analyze-info">{app.analyzeInfo.text}</p>
    {/if}
    <button
      class="btn primary big"
      id="to-units"
      type="button"
      disabled={!app.analyzeInfo.items ||
        app.split.state !== "ok" ||
        app.unknownMarks > 0}
      onclick={() => app.toUnits()}>下一步：切分單位</button
    >
  </div>
</section>

<TurnMenu
  at={menuAt}
  start={menuAt ? (app.cues[menuAt.i]?.start ?? 0) : 0}
  current={menuAt ? app.labelAt(menuAt.i) : ""}
  candidates={app.cands}
  onChoose={(i, speaker) => app.setMark(i, speaker)}
  onClose={() => (menuAt = null)}
/>
