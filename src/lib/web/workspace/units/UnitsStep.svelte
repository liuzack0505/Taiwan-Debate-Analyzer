<script lang="ts">
  import { getApp } from '../../context.ts';
  import { fmtTime } from '#lib/rule/segment.ts';
  import { formatEstimate, unitSplitEstimate } from '../../estimates.ts';
  import StepHead from '../frame/StepHead.svelte';
  import StepProgress from '../frame/StepProgress.svelte';
  import { SvelteSet } from 'svelte/reactivity';
  const app = getApp();
  const job = app.jobs.units;

  let plan = $derived(app.unitPlan);
  let turns = $derived(plan.turns);
  let have = $derived(plan.have);
  let st = $derived(app.currentRun?.stages?.units);
  let rows = $derived(
    turns.map((t, k) => ({
      turn: t,
      split: Boolean(have[k]),
      fallback: Boolean(have[k]?.fallback),
      units: plan.units.filter((u) => u.cue >= t.cues[0] && u.cue <= t.cues.at(-1)!),
    })),
  );
  let unitCount = $derived(rows.filter((r) => r.split).reduce((n, r) => n + r.units.length, 0));
  let missing = $derived(rows.filter((r) => !r.split).length);
  // 只有一個短單位的輪次本來就只有一行，不用收起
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
  let fallbacks = $derived(plan.fallback);
  const charsOf = (list: typeof rows) =>
    list.reduce((n, r) => n + r.turn.cues.reduce((m, c) => m + (app.assignment.cues[c]?.text.length ?? 0), 0), 0);
  let missingEst = $derived(
    unitSplitEstimate(charsOf(rows.filter((r) => !r.split)), missing, app.config?.units?.model),
  );
  let allEst = $derived(unitSplitEstimate(charsOf(rows), rows.length, app.config?.units?.model));
  let canStart = $derived(!app.busy && app.assignment.unknownMarks === 0 && turns.length > 0);
</script>

<section class="step" id="step-units">
  <StepHead title={app.source?.title} name="切分單位">
    {#snippet info()}
      <p id="units-count">
        {#if !turns.length}還沒有可以切分的發言，先在「講者與段落」標好講者。
        {:else}共 {turns.length} 輪發言：已切 {unitCount} 個單位{#if missing}，{missing} 輪還沒切{/if}{#if fallbacks}，{fallbacks} 輪沒有切成功、改成一句一個單位{/if}。{/if}{#if turns.length && !job.running}<span id="units-estimate">{!have.some(Boolean) ? '開始切分' : missing ? `切分變動的 ${missing} 輪` : '全部重新切分'}{formatEstimate(missing ? missingEst : allEst)}</span>{/if}
      </p>
    {/snippet}
    {#snippet actions()}
      {#if job.running}
        <StepProgress {job} id="units-progress" cancelId="cancel-units" bar />
      {:else if st?.status !== 'done' && !have.some(Boolean)}
        <button class="btn primary" id="start-units" type="button" disabled={!canStart} onclick={() => job.start({ mode: 'changed' })}>開始切分</button>
      {:else}
        {#if st?.status === 'done' && !missing}
          <button class="btn primary next" id="to-analysis" type="button" onclick={() => app.setStep('analysis')}>下一步</button>
        {/if}
        {#if missing}
          <button class="btn primary" id="redo-units-changed" type="button" disabled={!canStart} onclick={() => job.start({ mode: 'changed' })}>切分變動的 {missing} 輪</button>
        {/if}
        <button class="btn" id="redo-units-all" type="button" disabled={!canStart} onclick={() => app.askRedo('units')}>全部重新切分</button>
      {/if}
    {/snippet}
    {#snippet notes()}
      {#if app.assignment.unknownMarks}
        <p class="status error" id="units-unknown" role="status">
          還有 {app.assignment.unknownMarks} 個換人點不知道是誰，先到「講者與段落」選講者。<button class="btn small" type="button" onclick={() => app.setStep('speakers')}>前往講者與段落</button>
        </p>
      {/if}
      {#if job.error}<p class="status error" id="units-error" role="alert">{job.error}</p>{/if}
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
          <span class="b">{w.role ? "" : w.short}</span><strong
            >{w.name || w.label}</strong
          >
          {#if !r.split}<span class="sug-tag">還沒切</span
            >{:else if r.fallback && r.turn.cues.length > 1}<span
              class="sug-tag">一句一個單位</span
            >{/if}
          <span class="span"
            >{fmtTime(app.assignment.cues[r.turn.cues[0]].start)}–{fmtTime(
              app.assignment.cues[r.turn.cues.at(-1)!].end,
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
