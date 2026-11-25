<script lang="ts">
  import { markSpans } from '../shared/explore.ts';
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';

  // 「回應的是」：圖上選了的方塊（或線）回應的單位：講者、時間和全文，被回應的那幾句標出來。
  // 第 4 步的「討論點」分頁和探索頁的面板都用它，放在原本是清單的那一欄（column，高度固定）。
  // 放不下就在這一欄裡捲；換了內容就捲到第一個標出來的地方
  let {
    replied,
    byId,
    who,
    column,
  }: {
    replied: { id: string; spans: [number, number][] }[];
    byId: ReadonlyMap<string, Sentence>;
    who: (id: string) => Who;
    /** 放這一塊的那一欄（它自己捲） */
    column: HTMLElement | null;
  } = $props();

  let shown = $derived(replied.flatMap((r) => (byId.get(r.id) ? [{ ...r, unit: byId.get(r.id)!, segs: markSpans(byId.get(r.id)!.text, r.spans) }] : [])));
  // 捲到第一個標出來的地方（上面留一點）；這一欄沒有自己捲（手機的抽屜）就不動
  $effect(() => {
    void shown;
    if (!column || column.scrollHeight <= column.clientHeight) return;
    const mark = column.querySelector<HTMLElement>('#replied-units mark');
    column.scrollTop = mark ? Math.max(0, mark.getBoundingClientRect().top - column.getBoundingClientRect().top + column.scrollTop - 48) : 0;
  });
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
</script>

{#if shown.length}
  <div class="ru-box" id="replied-units" aria-live="off">
    <p class="ru-h">回應的是</p>
    {#each shown as r (r.id)}
      <div class="ru" data-replied-unit={r.id}>
        <p class="ru-who"><span class="dot" style="--c:{who(r.unit.speaker).color}"></span><span class="name">{nameOf(r.unit.speaker)}</span><span class="t">{fmtTime(r.unit.start)}</span></p>
        <p class="ru-text">{#each r.segs as seg, n (n)}{#if seg.on}<mark>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</p>
      </div>
    {/each}
  </div>
{/if}

<style>
  .ru-box { display: flex; flex-direction: column; gap: 10px; padding: 6px 8px 8px; }
  .ru-h { margin: 0; color: var(--muted); font-size: var(--fs-2xs); font-weight: 600; }
  .ru { padding-top: 8px; border-top: 1px solid var(--line); }
  .ru-who { margin: 0 0 4px; display: flex; align-items: center; gap: 6px; font-size: var(--fs-xs); }
  .ru-who .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--c); }
  .ru-who .name { font-weight: 600; }
  .ru-who .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .ru-text { margin: 0; font-size: var(--fs-s); line-height: 1.7; overflow-wrap: anywhere; }
  .ru-text mark { padding: 2px 0; border-radius: 3px; background: color-mix(in srgb, var(--accent) 32%, transparent); color: inherit; }
</style>
