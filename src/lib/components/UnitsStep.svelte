<script lang="ts">
  import { app } from "../client/app.svelte.ts";
  import { buildSentences, fmtTime } from "../shared/segment.ts";

  // 第 3 步「切分單位」：使用者按了才把每一輪發言送給語言模型切成單位（一個問題、一個主張或一個回答）。
  // 只看不改：每一輪一個標題，下面一行一個單位（行前面的線就是單位的開頭）；還沒切的輪次照句子顯示、標「還沒切」
  let turns = $derived(app.unitTurns);
  let have = $derived(app.unitsHave);
  let st = $derived(app.currentRun?.stages?.units);
  // 和分析一樣：用第 4 版的分組重建單位（太短的單位會併進旁邊的單位）。還沒切的輪次先用句子
  let groups = $derived(
    turns.flatMap((t, k) => have[k]?.starts ?? t.sentenceStarts),
  );
  let built = $derived(
    turns.length
      ? buildSentences(app.cues, app.analysisSpeakers(), { version: 4, groups })
      : [],
  );
  let rows = $derived(
    turns.map((t, k) => ({
      turn: t,
      split: Boolean(have[k]),
      fallback: Boolean(have[k]?.fallback),
      units: built.filter((u) => u.cue >= t.cues[0] && u.cue <= t.cues.at(-1)!),
    })),
  );
  let unitCount = $derived(
    rows.filter((r) => r.split).reduce((n, r) => n + r.units.length, 0),
  );
  let missing = $derived(rows.filter((r) => !r.split).length);
  let fallbacks = $derived(
    rows.filter((r) => r.split && r.fallback && r.turn.cues.length > 1).length,
  );
  let canStart = $derived(
    !app.unitsRunning &&
      !app.analyzing &&
      !app.summaryRunning &&
      app.unknownMarks === 0 &&
      turns.length > 0,
  );
</script>

<section class="step" id="step-units">
  <div class="step-head">
    <div>
      <p class="crumb">{app.source?.title || ""}</p>
      <h1>切分單位</h1>
    </div>
  </div>
  <div class="card units-bar" style="margin-top: 32px">
    <p id="units-count" style="margin: 0 0 12px">
      {#if !turns.length}還沒有可以切分的發言，先在「發言者分段」標好講者。
      {:else}共 {turns.length} 輪發言：已切 {unitCount} 個單位{#if missing}，{missing}
          輪還沒切{/if}{#if fallbacks}，{fallbacks} 輪沒有切成功、改成一句一個單位{/if}。{/if}
    </p>
    {#if app.unknownMarks}
      <p class="status error" id="units-unknown" role="status">
        還有 {app.unknownMarks} 個換人點不知道是誰，先到「發言者分段」選講者。<button
          class="btn small"
          type="button"
          onclick={() => app.setStep("speakers")}>前往發言者分段</button
        >
      </p>
    {/if}
    <div class="actions">
      {#if app.unitsRunning}
        <button
          class="btn"
          id="cancel-units"
          type="button"
          onclick={() => app.cancelUnits()}>取消</button
        >
        <div class="progress" id="units-progress">
          <div class="bar">
            <i
              style="width:{app.unitsProgress?.total
                ? (app.unitsProgress.done / app.unitsProgress.total) * 100
                : 0}%"
            ></i>
          </div>
          <span
            >切分中{app.unitsProgress
              ? ` ${app.unitsProgress.done} / ${app.unitsProgress.total} 輪`
              : "…"}</span
          >
        </div>
      {:else if missing || st?.status !== "done"}
        <button
          class="btn primary big"
          id="start-units"
          type="button"
          disabled={!canStart}
          onclick={() => app.startUnits()}
          >{missing && missing < turns.length
            ? `切分還沒切的 ${missing} 輪`
            : "開始切分"}</button
        >
      {:else}
        <button
          class="btn primary big"
          id="to-analysis"
          type="button"
          onclick={() => app.setStep("analysis")}>下一步：逐句分類</button
        >
      {/if}
    </div>
    {#if app.unitsError}<p class="status error" id="units-error" role="alert">
        {app.unitsError}
      </p>{/if}
  </div>

  <div class="units-list" id="units-list">
    {#each rows as r (r.turn.cues[0])}
      {@const w = app.who(r.turn.speaker)}
      <section
        class="u-turn"
        class:unsplit={!r.split}
        style="--c:{w.color}"
        data-turn={r.turn.cues[0]}
      >
        <div class="u-head">
          <span class="b">{w.mod ? "" : w.short}</span><strong
            >{w.name || w.label}</strong
          >
          {#if !r.split}<span class="sug-tag">還沒切</span
            >{:else if r.fallback && r.turn.cues.length > 1}<span
              class="sug-tag">一句一個單位</span
            >{/if}
          <span class="span"
            >{fmtTime(app.cues[r.turn.cues[0]].start)}–{fmtTime(
              app.cues[r.turn.cues.at(-1)!].end,
            )}</span
          >
        </div>
        {#each r.units as u (u.id)}
          <p class="u-unit" data-unit={u.cue}>{u.text}</p>
        {/each}
      </section>
    {/each}
  </div>
</section>
