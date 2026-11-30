<script lang="ts">
  import { tick } from "svelte";
  import { getApp } from "../../../context.ts";
  import { findCueIndex, fmtTime } from "#lib/rule/segment.ts";
  import { sectionTurns as turnsForSections, turns } from "#lib/rule/turns.ts";
  import { turnOrderChecks } from "#lib/rule/turn-order.ts";
  import EditConfirm from "./EditConfirm.svelte";
  import StepHead from "../../frame/StepHead.svelte";
  import SectionBand from "./SectionBand.svelte";
  import Player from "../../../explore/components/Player.svelte";
  import Transcript from "./Transcript.svelte";
  import TurnMenu from "./TurnMenu.svelte";
  import TurnChecks from "./TurnChecks.svelte";
  const app = getApp();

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
    const i = findCueIndex(app.assignment.cues, t);
    if (i !== current) current = i;
  };
  function seekToCue(i: number) {
    if (!player?.ready()) return;
    following = true;
    player.seek(app.assignment.cues[i].start);
    current = i;
  }
  // 其他畫面（分析結果）按了時間會到這裡：跳到影片該處，並把那一句捲到中間
  async function showAt(t: number) {
    const i = findCueIndex(app.assignment.cues, t);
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
      app.assignment.cues,
      app.assignment.speakers,
      app.assignment.cues.map((c) => Boolean(c.trimmed)),
    ),
  );
  let total = $derived(app.assignment.cues.at(-1)?.end || 1);
  let suggestedAt = $derived(
    new Set(app.assignment.turnMarks.filter((m) => m.suggested).map((m) => m.cue)),
  );
  let time = $derived.by(() => {
    const out: Record<string, number> = {};
    for (const t of ts)
      out[t.speaker] =
        (out[t.speaker] || 0) + app.assignment.cues[t.to].end - app.assignment.cues[t.from].start;
    return out;
  });
  const skipWhy = (cue: { trimReason?: string } | undefined) =>
    cue?.trimReason && cue.trimReason !== "使用者標記略過"
      ? `：${cue.trimReason}`
      : "";
  async function jumpToTurn(from: number) {
    player?.seek(app.assignment.cues[from].start);
    await tick();
    transcript?.scrollToTurn(from);
  }
  // 段落列表點一行：影片跳到那裡，頁面捲到逐字稿那一句
  async function focusTurn(from: number) {
    player?.seek(app.assignment.cues[from].start);
    await tick();
    transcript?.focusLine(from);
  }

  let editable = $derived(app.assignment.canEdit);
  // 講者模型在跑：第一次的建議（找候選人和建議講者）或「重新建議」
  let running = $derived(app.assignment.split.state === "running" || app.assignment.suggesting);
  // 段落：每一輪有內容、沒略過的發言（rule/turns.ts 的段落輪次，和伺服器一樣），讓使用者分類
  let sectionTurns = $derived(
    turnsForSections(app.assignment.cues, app.assignment.speakers, app.assignment.cues.map((c) => Boolean(c.trimmed)))
      .map((t) => ({
        from: t.from,
        to: t.to,
        label: app.who(t.speaker).label,
        color: app.who(t.speaker).color,
      })),
  );
  let spoke = $derived(new Set(app.assignment.speakers));

  // 發言順序的提醒：講者模型建議完、使用者改過換人點或段落種類之後都重算；沒問題的先收起來（只在這個畫面）
  let dismissed = $state(new Set<number>());
  let orderChecks = $derived(
    !editable || running || app.assignment.split.state !== "ok"
      ? []
      : turnOrderChecks(ts, app.assignment.sections).filter((c) => !dismissed.has(c.at)),
  );
  let checkAt = $derived(new Set(orderChecks.map((c) => c.at)));

  // ---- 換人選單 ----
  let menuAt = $state<{ i: number; anchor: HTMLElement } | null>(null);
</script>

<section class="step" id="step-speakers">
  <StepHead title={app.source?.title} name="講者與段落">
    {#snippet info()}
      {#if app.assignment.split.state === "ok"}
        <p id="speakers-info">{app.speakersInfo}</p>
        {#if app.assignment.unknownMarks}
          <p id="unknown-marks" class="status error" role="status">還有 {app.assignment.unknownMarks} 個換人點不知道是誰（標著「選擇講者」），選好講者才能切分單位。</p>
        {/if}
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if running}
        <span class="busy" id="split-status" role="status">{app.assignment.split.state === "running" ? app.assignment.splitStatus : "講者模型建議中…"}</span>
        <button class="btn" id="cancel-speakers" type="button" onclick={() => app.assignment.cancelSuggest()}>取消</button>
      {:else if app.assignment.split.state !== "ok"}
        <button class="btn primary" id="start-speakers" type="button" onclick={() => app.resume()}>開始建議</button>
      {:else}
        <button
          class="btn primary next"
          id="to-units"
          type="button"
          disabled={!app.analyzeInfo.items || app.assignment.unknownMarks > 0}
          onclick={() => app.toUnits()}>下一步</button
        >
        {#if editable}
          <button
            class="btn"
            id="suggest"
            type="button"
            title="只請講者模型重新建議每一輪的講者和段落種類；你標的換人點和選的種類都留著"
            disabled={Boolean(app.busyExcept('speakers'))}
            onclick={() => app.askRedo("speakers")}>重新建議</button
          >
        {/if}
      {/if}
    {/snippet}
    {#snippet notes()}
      {#if !running && (app.assignment.split.state === "error" || app.assignment.warning || app.assignment.splitText === "已取消")}
        <p class="pill-note" class:error={app.assignment.split.state === "error"} id="split-status" role="status">{app.assignment.split.state === "idle" ? app.assignment.splitText : app.assignment.splitStatus}</p>
      {/if}
      <p class="status ok" class:error={app.assignment.saveError} id="save-status" role="status">{app.assignment.saveStatus}</p>
      <EditConfirm />
    {/snippet}
  </StepHead>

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
          app.assignment.cues[t.to].end - app.assignment.cues[t.from].start,
        )}
        <button
          type="button"
          class={[
            w.role ? "mod" : "",
            t.trimmed ? "trim" : "",
            suggestedAt.has(t.from) ? "suggested" : "",
          ]
            .join(" ")
            .trim()}
          style="--c:{w.color};flex:{(dur / total) * 1000}"
          data-from={t.from}
          title="{w.label} {fmtTime(app.assignment.cues[t.from].start)}–{fmtTime(
            app.assignment.cues[t.to].end,
          )}{t.trimmed ? `（略過${skipWhy(app.assignment.cues[t.from])}）` : ''}"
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
    <TurnChecks
      checks={orderChecks}
      cues={app.assignment.cues}
      who={app.who}
      onJump={focusTurn}
      onDismiss={(cue) => (dismissed = new Set(dismissed).add(cue))}
    />
    {#if app.assignment.cues.length}
      <SectionBand
        cues={app.assignment.cues}
        turns={sectionTurns}
        saved={app.assignment.sections}
        {total}
        {editable}
        onChange={(sections) => app.assignment.setSections(sections)}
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
        <span>逐字稿 · {app.assignment.cues.length} 段 · 點文字換人，點時間跳到影片</span>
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
        cues={app.assignment.cues}
        speakers={app.assignment.speakers}
        turnMarks={app.assignment.turnMarks}
        {checkAt}
        who={app.who}
        {editable}
        {current}
        {following}
        {scrollNonce}
        onSeek={seekToCue}
        onPick={(i, anchor) => (menuAt = { i, anchor })}
        onRemove={(i) => app.assignment.removeMark(i)}
        onMove={(from, to) => app.assignment.moveMark(from, to)}
        onUserScroll={() => hasPlayer && (following = false)}
      />
    </section>
  </div>

</section>

<TurnMenu
  at={menuAt}
  start={menuAt ? (app.assignment.cues[menuAt.i]?.start ?? 0) : 0}
  current={menuAt ? app.assignment.labelAt(menuAt.i) : ""}
  candidates={app.cands}
  onChoose={(i, speaker) => app.assignment.setMark(i, speaker)}
  onClose={() => (menuAt = null)}
/>
