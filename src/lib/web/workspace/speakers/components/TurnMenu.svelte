<script lang="ts">
  import { tick } from 'svelte';
  import { fmtTime, MOD, OTHER, SKIP } from '#lib/rule/segment.ts';
  import type { Who } from '../../../util.ts';
  import { ROLE_NAME } from '#lib/rule/candidates.ts';

  // 「換人」選單：選這一句開始的發言者（主持人、某位候選人、其他、略過）
  let {
    at,
    start,
    current,
    candidates,
    onChoose,
    onClose,
  }: {
    at: { i: number; anchor: HTMLElement } | null;
    start: number; // 這一句的開始時間
    current: string; // 這一句目前的講者
    candidates: Who[];
    onChoose: (i: number, speaker: string) => void;
    onClose: () => void;
  } = $props();

  let menu = $state<HTMLDivElement>();
  let top = $state(0);
  let left = $state(0);

  $effect(() => {
    if (!at) return;
    const r = at.anchor.getBoundingClientRect();
    top = window.scrollY + r.bottom + 4;
    left = window.scrollX + r.left;
    tick().then(() => {
      if (!menu) return;
      left = Math.max(
        8,
        Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - menu.offsetWidth - 8),
      );
      menu.querySelector('button')?.focus();
    });
  });

  // 點選單外面（但不是點另一句的文字或第一段的標題）就關掉；Esc 也關掉
  function outside(e: MouseEvent) {
    if (!at) return;
    const t = e.target as HTMLElement;
    if (!t.closest('#turn-menu') && !t.closest('#transcript .txt, #transcript .turn-head[data-first]')) onClose();
  }
  let items = $derived([
    { id: MOD, label: ROLE_NAME.mod, color: null as string | null },
    ...candidates.map((c) => ({ id: c.id, label: c.label, color: c.color as string | null })),
    { id: OTHER, label: ROLE_NAME.other, color: null },
    { id: SKIP, label: '略過（不分析）', color: null },
  ]);
</script>

<svelte:document onclick={outside} onkeydown={(e) => e.key === 'Escape' && at && onClose()} />

{#if at}
  <div class="turn-menu" id="turn-menu" role="menu" bind:this={menu} style="top:{top}px;left:{left}px" data-cue={at.i}>
    <div class="hint" style="margin:4px 8px">{at.i === 0 ? '一開始的發言者：' : `${fmtTime(start)} 這一句開始是：`}</div>
    {#each items as it (it.id)}
      <button type="button" role="menuitem" data-speaker={it.id} class:on={current === it.id} onclick={() => {
        const i = at!.i; // 關掉選單之後 at 就是 null 了
        onClose();
        onChoose(i, it.id);
      }}
        >{#if it.color}<span class="badge" style="--c:{it.color}">&nbsp;</span>{/if}{it.label}{current === it.id ? '（目前）' : ''}</button
      >
    {/each}
  </div>
{/if}
