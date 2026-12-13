<script lang="ts">
  import type { Sentence } from '#lib/definition/type/unit.ts';
  import type { Who } from '../../util.ts';
  import RepliedUnits from '../../shared/components/RepliedUnits.svelte';
  import Switcher from './Switcher.svelte';

  let {
    rows,
    analyzed,
    selectedId,
    replied = [],
    byId,
    who,
    onSelect,
    open = true,
  }: {
    rows: { id: string; title: string; size: number }[];
    analyzed: boolean;
    selectedId: string | null;
    replied?: { id: string; spans: [number, number][] }[];
    byId: ReadonlyMap<string, Sentence>;
    who: (id: string) => Who;
    onSelect: (id: string) => void;
    open?: boolean;
  } = $props();

  let row = $derived(rows.find((r) => r.id === selectedId) ?? null);
  let shown = $derived(replied.filter((r) => byId.has(r.id)));
  let column = $state<HTMLElement | null>(null);
</script>

<Switcher id="chain" prevLabel="上一個討論點" nextLabel="下一個討論點">
  <span class="count">討論點</span>{#if row}<span class="sw-sub cm-name" id="chain-name" data-chain={row.id}>{row.title}</span>{/if}
</Switcher>
{#if open}
  <div class="ep-body" id="chain-body">
    {#if !analyzed}
      <p class="ep-none" id="chains-none">這份分析沒有整理討論點。重做回應分析之後，這裡可以一個一個看每一件事的提問和回應。</p>
    {:else if !rows.length}
      <p class="ep-none">這場沒有找到交鋒。</p>
    {:else}
      <nav class="cm-col" aria-label="全部討論點" bind:this={column}>
        <RepliedUnits replied={shown} {byId} {who} {column} />
        <ol class="chain-list" id="chain-list" hidden={shown.length > 0}>
          {#each rows as r, i (r.id)}
            <li>
              <button type="button" class="cl-row" data-chain-row={r.id} aria-current={r.id === selectedId ? 'true' : undefined} aria-label="第 {i + 1} 個討論點：{r.title}，{r.size} 段" onclick={() => onSelect(r.id)}>
                <span class="cl-n">{i + 1}</span>
                <span class="tx">{r.title}</span>
                <span class="cl-size">{r.size} 段</span>
              </button>
            </li>
          {/each}
        </ol>
      </nav>
    {/if}
  </div>
{/if}

<style>
  .cm-name { display: inline-block; max-width: 100%; margin-left: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }
  /* 這一欄的高度固定：換成「回應的是」再換回來，面板的高度都不變 */
  .cm-col { box-sizing: border-box; height: min(42vh, 340px); margin-top: 4px; overflow-y: auto; }
  .chain-list { list-style: none; margin: 0; padding: 0 2px 0 0; }
  .cl-row { width: 100%; min-height: 40px; display: flex; align-items: center; gap: 8px; padding: 5px 8px; border: 0; border-radius: 10px; background: transparent; color: var(--ink); font-size: 14px; text-align: left; cursor: pointer; }
  .cl-row:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .cl-row[aria-current='true'] { background: var(--accent-tint); font-weight: 600; }
  .cl-n { flex: none; min-width: 20px; color: var(--muted); font-size: 12px; font-weight: 400; text-align: right; font-variant-numeric: tabular-nums; }
  .cl-row .tx { flex: 1 1 auto; min-width: 0; }
  .cl-size { flex: 0 0 auto; color: var(--muted); font-size: 12px; font-weight: 400; white-space: nowrap; }
  /* 手機的抽屜：內容在抽屜裡捲，這一欄不用自己的高度 */
  @media (max-width: 699px) {
    .cm-col { height: auto; overflow: visible; }
  }
</style>
