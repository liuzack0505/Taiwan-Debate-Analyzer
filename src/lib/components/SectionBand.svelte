<script lang="ts">
  import type { Section, SectionKind } from '../shared/exchanges.ts';
  import { kindAt, SECTION_KINDS, sectionRows, sectionsFromTurns } from '../shared/exchanges.ts';
  import { SECTION_LABELS } from '../shared/labels.ts';
  import { fmtTime } from '../shared/segment.ts';
  import type { Cue } from '../shared/types.ts';

  // 段落：每一輪發言（同一位講者連續說的話）一行，由使用者選它是申論、提問還是交叉詰問；程式不猜。
  // 一輪發言跨兩個階段時（例如申論接著提問，中間沒有主持人），使用者可以從某一句分開成兩行，分開的地方沒分類也會存著。
  // 改了就把整份段落和分開點交給 onChange（相鄰同一種的行併成一段，沒分類的不存）
  let {
    cues,
    turns,
    saved,
    breaks = [],
    total,
    editable = true,
    onChange,
    onJump,
  }: {
    cues: Cue[];
    /** 要分類的發言（略過的內容不放），依時間排 */
    turns: { from: number; to: number; label: string; color: string }[];
    saved: Section[] | null;
    /** 使用者把一輪發言分開的地方（cue 編號） */
    breaks?: number[];
    total: number;
    editable?: boolean;
    onChange: (next: { sections: Section[]; breaks: number[] }) => void;
    /** 點時間：跳到這一行 */
    onJump?: (from: number) => void;
  } = $props();

  let rows = $derived(sectionRows(turns, breaks, saved));
  let kinds = $derived(rows.map((r) => kindAt(saved, r.from)));
  let done = $derived(kinds.filter(Boolean).length);
  const time = (i: number) => cues[i]?.start ?? 0;
  const endTime = (to: number) => cues[to]?.end ?? total;
  const short = (text: string, n: number) => (text.length > n ? `${text.slice(0, n)}…` : text);
  const opening = (r: { from: number; to: number }) => short(cues.slice(r.from, r.to + 1).map((c) => c.text.trim()).join(''), 28);
  /** 這一行可以從哪一句分開：第一句以外、有文字的 cue */
  const splitPoints = (r: { from: number; to: number }) => cues.slice(r.from + 1, r.to + 1).flatMap((c, k) => (c.text.trim() ? [r.from + 1 + k] : []));

  function setKind(k: number, kind: SectionKind | null) {
    onChange({ sections: sectionsFromTurns(rows, kinds.map((x, n) => (n === k ? kind : x))), breaks: [...breaks] });
  }
  // 從第 at 句分開：兩邊先都是原本那一行的種類，段落不變，只多一個分開點
  function split(at: number) {
    onChange({ sections: (saved ?? []).map((s) => ({ ...s })), breaks: [...breaks, at].sort((a, b) => a - b) });
  }
  // 第 k 行併回上一行：拿掉分開點，合起來的一行用上一行的種類
  function merge(k: number) {
    const nextBreaks = breaks.filter((c) => c !== rows[k].from);
    const nextKinds = kinds.map((x, n) => (n === k ? kinds[k - 1] : x));
    const joined = rows.map((r, n) => (n === k - 1 ? { ...r, to: rows[k].to } : r)).filter((_, n) => n !== k);
    onChange({ sections: sectionsFromTurns(joined, nextKinds.filter((_, n) => n !== k)), breaks: nextBreaks });
  }
</script>

<div class="section-band" id="sections" aria-label="辯論的段落">
  <div class="sb-head">
    <span>段落</span>
    <small class="muted" id="sections-count">已分類 {done} / {rows.length} 段發言。{#if done < rows.length}沒分類的發言，分析時當成申論。{/if}</small>
  </div>
  <div class="sb-bar" aria-hidden="true">
    {#each rows as r, k (r.from)}
      <span class="sb-seg k-{kinds[k] ?? 'none'}" style="flex:{Math.max(0.5, endTime(r.to) - time(r.from))}" title="{r.label} {fmtTime(time(r.from))}：{kinds[k] ? SECTION_LABELS[kinds[k]] : '未分類'}"></span>
    {/each}
  </div>
  <ol class="sb-list">
    {#each rows as r, k (r.from)}
      {@const points = editable ? splitPoints(r) : []}
      <li data-turn={r.from} class:sb-split={r.split}>
        {#if onJump}
          <button class="sb-time" type="button" onclick={() => onJump(r.from)} title="跳到這一段">{fmtTime(time(r.from))}</button>
        {:else}
          <span class="sb-time">{fmtTime(time(r.from))}</span>
        {/if}
        <span class="sb-who" style="--c:{r.color}">{r.label}</span>
        <span class="sb-text muted">{opening(r)}</span>
        {#if editable}
          <select class="mini-select sb-kind" data-turn-kind={r.from} aria-label="{r.label} {fmtTime(time(r.from))} 這一段的種類" value={kinds[k] ?? ''} onchange={(e) => setKind(k, (e.currentTarget.value || null) as SectionKind | null)}>
            <option value="">未分類</option>
            {#each SECTION_KINDS as x (x)}<option value={x}>{SECTION_LABELS[x]}</option>{/each}
          </select>
          <span class="sb-act">
            {#if r.split}
              <button class="btn" type="button" data-turn-merge={r.from} onclick={() => merge(k)}>併回上一段</button>
            {/if}
            {#if points.length}
              <select class="mini-select" data-turn-split={r.from} aria-label="{r.label} {fmtTime(time(r.from))} 這一段從哪一句分開" value="" onchange={(e) => e.currentTarget.value && split(Number(e.currentTarget.value))}>
                <option value="">從這句分開…</option>
                {#each points as c (c)}<option value={c}>{fmtTime(time(c))} {short(cues[c].text.trim(), 16)}</option>{/each}
              </select>
            {/if}
          </span>
        {:else}
          <b class="sb-kind">{kinds[k] ? SECTION_LABELS[kinds[k]] : '未分類'}</b>
        {/if}
      </li>
    {/each}
  </ol>
</div>
