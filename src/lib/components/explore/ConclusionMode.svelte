<script lang="ts">
  import { preview } from '../../shared/explore.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import type { Sentence, SummaryFile } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';
  import Switcher from './Switcher.svelte';
  import { tapTwice } from '../../client/double-tap.ts';

  // 面板的「結論」模式：用 ‹ › 換候選人、換政見方向（都是一個圈），列出那個方向的主張；點一項主張，畫布標出它依據的單位，
  // 面板換成這項主張和依據的單位（上一句、下一句、取消）。取消回到主張清單（畫布移回去由外面做）
  let {
    summary,
    who,
    selected,
    at,
    units,
    focusId,
    open = true,
    onIdea,
    onStep,
    onUnit,
    onPlay = () => {},
    onCancel,
  }: {
    summary: SummaryFile | null;
    who: (id: string) => Who;
    /** 選了的主張的鍵（候選人|方向|主張） */
    selected: string | null;
    /** 看到依據的第幾句 */
    at: number;
    /** 選了的主張依據的單位（還在逐字稿裡的） */
    units: Sentence[];
    focusId: string | null;
    open?: boolean;
    onIdea: (key: string) => void;
    onStep: (by: number) => void;
    onUnit: (id: string) => void;
    /** 連點兩下清單裡的一句：影片從那裡播 */
    onPlay?: (id: string) => void;
    onCancel: () => void;
  } = $props();

  let cands = $derived(summary?.candidates ?? []);
  let candId = $state<string | null>(null);
  let dirAt = $state(0);
  let cand = $derived(cands.find((c) => c.id === candId) ?? cands[0] ?? null);
  let dir = $derived(cand?.directions[Math.min(dirAt, Math.max(0, cand.directions.length - 1))] ?? null);
  let di = $derived(cand ? Math.min(dirAt, Math.max(0, cand.directions.length - 1)) : 0);
  // 候選人和政見方向都是一個圈：最後一個的下一個是第一個
  const wrap = (i: number, n: number) => ((i % n) + n) % n;
  const turnCand = (by: number) => {
    const i = cands.findIndex((c) => c.id === cand?.id);
    candId = cands[wrap(i + by, cands.length)].id;
    dirAt = 0;
  };
  const turnDir = (by: number) => {
    if (cand?.directions.length) dirAt = wrap(di + by, cand.directions.length);
  };
  let idea = $derived.by(() => {
    if (!selected || !summary) return null;
    const [cid, d, i] = selected.split('|');
    return summary.candidates.find((c) => c.id === cid)?.directions[Number(d)]?.ideas[Number(i)] ?? null;
  });
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
</script>

{#if idea}
  <!-- 「回到政見」在「依據」那一列的上面；面板收起來只留「依據」那一列 -->
  {#if open}<div class="back-row"><button type="button" class="ep-back" id="idea-cancel" onclick={onCancel}>← 回到政見</button></div>{/if}
  <Switcher id="idea" prevLabel="上一句" nextLabel="下一句" onPrev={units.length > 1 ? () => onStep(-1) : undefined} onNext={units.length > 1 ? () => onStep(1) : undefined}>
    依據 <span class="count" id="idea-count">{units.length ? `第 ${at + 1} / ${units.length} 句` : ''}</span>
  </Switcher>
{:else if cand}
  <Switcher id="idea-cand" prevLabel="上一位候選人" nextLabel="下一位候選人" onPrev={cands.length > 1 ? () => turnCand(-1) : undefined} onNext={cands.length > 1 ? () => turnCand(1) : undefined}>
    <span class="dot" style="--c:{who(cand.id).color}"></span><span class="sw-sub" data-idea-cand={cand.id}>{nameOf(cand.id)}</span>
  </Switcher>
{:else}
  <Switcher id="idea-cand" prevLabel="" nextLabel="">結論</Switcher>
{/if}
{#if open}
  <div class="ep-body" id="conclusion-body">
    {#if !summary}
      <p class="ep-none" id="ex-no-summary">還沒有產生結論。到「政見摘要」那一步產生之後，這裡會列出每位候選人的政見，點一項就會標出它依據的發言。</p>
    {:else if idea}
      <div class="ep-card" id="idea-current" data-idea={selected}>
        <p class="it">{idea.text}</p>
      </div>
      {#if units.length}
        <ol class="ep-units" aria-label="依據的發言">
          {#each units as u (u.id)}
            <li>
              <button type="button" class="ep-unit" class:focus={focusId === u.id} data-idea-unit={u.id} onclick={() => onUnit(u.id)} ondblclick={() => onPlay(u.id)} onpointerup={(e) => tapTwice(e, u.id, () => onPlay(u.id))}>
                <span class="dot" style="--c:{who(u.speaker).color}"></span><span class="t">{fmtTime(u.start)}</span><span class="tx">{nameOf(u.speaker)}：{preview(u.text, 16)}</span>
              </button>
            </li>
          {/each}
        </ol>
      {:else}<p class="ep-none">依據的發言不在逐字稿裡了。</p>{/if}
    {:else}
      {#if cand?.error}
        <p class="ep-none">這位候選人的摘要沒有做成。</p>
      {:else if cand && !cand.directions.length}
        <p class="ep-none">這位候選人沒有整理出政見。</p>
      {:else if cand}
        <div class="dirs">
          <Switcher id="idea-dir" prevLabel="上一個方向" nextLabel="下一個方向" onPrev={cand.directions.length > 1 ? () => turnDir(-1) : undefined} onNext={cand.directions.length > 1 ? () => turnDir(1) : undefined}>
            <span class="sw-sub" data-idea-dir={di}>{dir?.title}</span> <span class="count">{di + 1} / {cand.directions.length}</span>
          </Switcher>
        </div>
        {#if dir}
          <ul class="ideas">
            {#each dir.ideas as it, ii (ii)}
              {@const k = `${cand.id}|${di}|${ii}`}
              <li>
                <button type="button" class="ex-idea" data-idea={k} onclick={() => onIdea(k)}>{it.text}<span class="n">{it.sentenceIds.length} 句</span></button>
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    {/if}
  </div>
{/if}

<style>
  .back-row { padding: 0 12px 2px; }
  .back-row :global(.ep-back) { margin-top: 0; }
  .it { font-size: 15px; line-height: 1.6; }
  .dirs { margin: 10px -12px 0; }
  .dirs :global(.sw-title) { font-size: 14px; }
  .ideas { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .ex-idea { width: 100%; text-align: left; padding: 10px 12px; border: 1px solid transparent; border-radius: 14px; background: color-mix(in srgb, var(--paper) 85%, transparent); color: var(--ink); font-size: 14px; line-height: 1.6; cursor: pointer; }
  .ex-idea:hover { border-color: var(--rule); }
  .ex-idea .n { margin-left: 8px; font-size: 12px; color: var(--muted); white-space: nowrap; }
</style>
