<script lang="ts">
  import type { Section, SectionKind } from '#lib/rule/exchanges.ts';
  import { kindAt, SECTION_KINDS, sectionsFromTurns } from '#lib/rule/exchanges.ts';
  import { SECTION_LABELS } from '#lib/definition/label.ts';
  import { fmtTime } from '#lib/rule/segment.ts';
  import type { Cue } from '#lib/definition/type/cue.ts';

  let {
    cues,
    turns,
    saved,
    total,
    editable = true,
    onChange,
    onJump,
  }: {
    cues: Cue[];
    turns: { from: number; to: number; label: string; color: string }[];
    saved: Section[] | null;
    total: number;
    editable?: boolean;
    onChange: (sections: Section[]) => void;
    onJump?: (from: number) => void;
  } = $props();

  let rows = $derived(turns);
  let kinds = $derived(rows.map((r) => kindAt(saved, r.from)));
  let done = $derived(kinds.filter(Boolean).length);
  const time = (i: number) => cues[i]?.start ?? 0;
  const endTime = (to: number) => cues[to]?.end ?? total;
  const short = (text: string, n: number) => (text.length > n ? `${text.slice(0, n)}…` : text);
  const opening = (r: { from: number; to: number }) =>
    short(
      cues
        .slice(r.from, r.to + 1)
        .map((c) => c.text.trim())
        .join(''),
      28,
    );

  function setKind(k: number, kind: SectionKind | null) {
    onChange(
      sectionsFromTurns(
        rows,
        kinds.map((x, n) => (n === k ? kind : x)),
      ),
    );
  }
  function clickRow(e: MouseEvent, from: number) {
    if ((e.target as HTMLElement).closest('select')) return;
    onJump?.(from);
  }
  function keyRow(e: KeyboardEvent, from: number) {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onJump?.(from);
  }
</script>

<div class="section-band" id="sections" aria-label="辯論的段落">
  <div class="sb-head">
    <span>段落</span>
    <small class="muted" id="sections-count">已分類 {done} / {rows.length} 段發言。{#if done < rows.length}沒分類的發言，分析時當成申論。{/if}</small>
  </div>
  <ul class="sb-legend" id="sections-legend" aria-label="段落帶的圖例">
    {#each [...SECTION_KINDS, 'none'] as k (k)}
      <li data-legend={k}><span class="sb-seg k-{k}" aria-hidden="true"></span>{SECTION_LABELS[k] ?? '未分類'}</li>
    {/each}
  </ul>
  <div class="sb-bar" aria-hidden="true">
    {#each rows as r, k (r.from)}
      <span class="sb-seg k-{kinds[k] ?? 'none'}" style="flex:{Math.max(0.5, endTime(r.to) - time(r.from))}" title="{r.label} {fmtTime(time(r.from))}：{kinds[k] ? SECTION_LABELS[kinds[k]] : '未分類'}"></span>
    {/each}
  </div>
  <ol class="sb-list">
    {#each rows as r, k (r.from)}
      {#if onJump}
        <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
        <li data-turn={r.from} class="sb-row" role="button" tabindex="0" title="跳到逐字稿的這一句" onclick={(e) => clickRow(e, r.from)} onkeydown={(e) => keyRow(e, r.from)}>
          {@render row(r, k)}
        </li>
      {:else}
        <li data-turn={r.from}>{@render row(r, k)}</li>
      {/if}
    {/each}
  </ol>
</div>

{#snippet row(r: { from: number; to: number; label: string; color: string }, k: number)}
        <span class="sb-time">{fmtTime(time(r.from))}</span>
        <span class="sb-who" style="--c:{r.color}">{r.label}</span>
        <span class="sb-text muted">{opening(r)}</span>
        {#if editable}
          <select class="mini-select sb-kind" data-turn-kind={r.from} aria-label="{r.label} {fmtTime(time(r.from))} 這一段的種類" value={kinds[k] ?? ''} onchange={(e) => setKind(k, (e.currentTarget.value || null) as SectionKind | null)}>
            <option value="">未分類</option>
            {#each SECTION_KINDS as x (x)}<option value={x}>{SECTION_LABELS[x]}</option>{/each}
          </select>
        {:else}
          <b class="sb-kind">{kinds[k] ? SECTION_LABELS[kinds[k]] : '未分類'}</b>
        {/if}
{/snippet}
