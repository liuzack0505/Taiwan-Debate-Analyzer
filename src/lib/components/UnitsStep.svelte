<script lang="ts">
  import { app } from "../client/app.svelte.ts";
  import { buildSentences, fmtTime } from "../shared/segment.ts";
  import { formatEstimate, unitSplitEstimate } from "../shared/estimates.ts";
  import StepHead from "./StepHead.svelte";
  import { SvelteSet } from "svelte/reactivity";

  // 第 3 步「切分單位」：使用者按了才把每一輪發言送給語言模型切成單位（一個問題、一個主張或一個回答）。
  // 只看不改：每一輪一個標題，下面一行一個單位（行前面的線就是單位的開頭）；還沒切的輪次照句子顯示、標「還沒切」。
  // 一輪預設收起來，只顯示第一個單位的第一行（整頁才不會很長）；標題的按鈕展開這一輪，「全部展開」「全部收起」一次改全部
  let turns = $derived(app.unitTurns);
  let have = $derived(app.unitsHave);
  let st = $derived(app.currentRun?.stages?.units);
  // 和分析一樣：用第 4 版的分組重建單位（太短的單位會併進旁邊的單位）。還沒切的輪次先用句子
  let groups = $derived(
    turns.flatMap((t, k) => have[k]?.starts ?? t.sentenceStarts),
  );
  let built = $derived(
    turns.length
      ? buildSentences(app.cues, app.analysisSpeakers(), { version: 4, groups, minChars: app.unitsFile?.minUnitChars ?? app.config?.minUnitChars })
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
  // 展開的輪次（用這一輪第一句的編號記）。只有一個短單位的輪次本來就只有一行，不用收起
  const opened = new SvelteSet<number>();
  const SHORT = 24;
  const foldable = (r: (typeof rows)[number]) => r.units.length > 1 || (r.units[0]?.text.length ?? 0) > SHORT;
  let allOpen = $derived(rows.some(foldable) && rows.filter(foldable).every((r) => opened.has(r.turn.cues[0])));
  function toggle(cue: number) {
    if (opened.has(cue)) opened.delete(cue);
    else opened.add(cue);
  }
  function toggleAll() {
    if (allOpen) opened.clear();
    else for (const r of rows.filter(foldable)) opened.add(r.turn.cues[0]);
  }
  let fallbacks = $derived(
    rows.filter((r) => r.split && r.fallback && r.turn.cues.length > 1).length,
  );
  // 粗估：還沒切的輪次，和全部重切
  const charsOf = (list: typeof rows) => list.reduce((n, r) => n + r.turn.cues.reduce((m, c) => m + (app.cues[c]?.text.length ?? 0), 0), 0);
  let missingEst = $derived(unitSplitEstimate(charsOf(rows.filter((r) => !r.split)), missing, app.config?.units?.model));
  let allEst = $derived(unitSplitEstimate(charsOf(rows), rows.length, app.config?.units?.model));
  let canStart = $derived(
    !app.unitsRunning &&
      !app.analyzing &&
      !app.summaryRunning &&
      app.unknownMarks === 0 &&
      turns.length > 0,
  );
</script>

<section class="step" id="step-units">
  <StepHead title={app.source?.title} name="切分單位">
    {#snippet info()}
      <p id="units-count">
        {#if !turns.length}還沒有可以切分的發言，先在「講者與段落」標好講者。
        {:else}共 {turns.length} 輪發言：已切 {unitCount} 個單位{#if missing}，{missing} 輪還沒切{/if}{#if fallbacks}，{fallbacks} 輪沒有切成功、改成一句一個單位{/if}。{/if}{#if turns.length && !app.unitsRunning}<span id="units-estimate">{!have.some(Boolean) ? '開始切分' : missing ? `切分變動的 ${missing} 輪` : '全部重新切分'}{formatEstimate(missing ? missingEst : allEst)}</span>{/if}
      </p>
    {/snippet}
    {#snippet actions()}
      {#if app.unitsRunning}
        <div class="progress" id="units-progress">
          <div class="bar"><i style="width:{app.unitsProgress?.total ? (app.unitsProgress.done / app.unitsProgress.total) * 100 : 0}%"></i></div>
          <span>切分中{app.unitsProgress ? ` ${app.unitsProgress.done} / ${app.unitsProgress.total} 輪` : '…'}</span>
        </div>
        <button class="btn" id="cancel-units" type="button" onclick={() => app.cancelUnits()}>取消</button>
      {:else if st?.status !== 'done' && !have.some(Boolean)}
        <button class="btn primary" id="start-units" type="button" disabled={!canStart} onclick={() => app.startUnits('changed')}>開始切分</button>
      {:else}
        {#if st?.status === 'done' && !missing}
          <button class="btn primary next" id="to-analysis" type="button" onclick={() => app.setStep('analysis')}>下一步</button>
        {/if}
        {#if missing}
          <button class="btn primary" id="redo-units-changed" type="button" disabled={!canStart} onclick={() => app.startUnits('changed')}>切分變動的 {missing} 輪</button>
        {/if}
        <button class="btn" id="redo-units-all" type="button" disabled={!canStart} onclick={() => app.askRedo('units')}>全部重新切分</button>
      {/if}
    {/snippet}
    {#snippet notes()}
      {#if app.unknownMarks}
        <p class="status error" id="units-unknown" role="status">
          還有 {app.unknownMarks} 個換人點不知道是誰，先到「講者與段落」選講者。<button class="btn small" type="button" onclick={() => app.setStep('speakers')}>前往講者與段落</button>
        </p>
      {/if}
      {#if app.unitsError}<p class="status error" id="units-error" role="alert">{app.unitsError}</p>{/if}
    {/snippet}
  </StepHead>

  {#if rows.some(foldable)}
    <div class="units-tools">
      <button class="btn small" id="units-toggle-all" type="button" aria-controls="units-list" onclick={toggleAll}>{allOpen ? "全部收起" : "全部展開"}</button>
    </div>
  {/if}
  <div class="units-list" id="units-list">
    {#each rows as r (r.turn.cues[0])}
      {@const w = app.who(r.turn.speaker)}
      {@const cue = r.turn.cues[0]}
      {@const canFold = foldable(r)}
      {@const open = !canFold || opened.has(cue)}
      <section
        class="u-turn"
        class:unsplit={!r.split}
        class:folded={!open}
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
          {#if canFold}
            <button class="u-fold" type="button" data-fold={cue} aria-expanded={open} aria-controls="units-{cue}" onclick={() => toggle(cue)}>{open ? "收起" : r.units.length > 1 ? `展開 ${r.units.length} 個單位` : "展開全文"}</button>
          {/if}
        </div>
        <div class="u-body" id="units-{cue}">
          {#each open ? r.units : r.units.slice(0, 1) as u (u.id)}
            <p class="u-unit" data-unit={u.cue}>{u.text}</p>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</section>
