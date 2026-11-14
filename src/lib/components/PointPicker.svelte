<script lang="ts">
  import { tick } from 'svelte';

  // 一個單位的「討論點」勾選單：按鈕上是它在幾個討論點，打開是全部討論點的清單，勾了就在、沒勾就不在（都沒勾就是不在任何討論點）。
  // 每勾一次就存。鍵盤：Enter 或空白鍵打開，上下鍵移動，空白鍵勾選，Esc 關掉並回到按鈕；點外面也關掉
  let {
    unit,
    points,
    value,
    onChange,
  }: {
    unit: string;
    points: { id: string; title: string }[];
    /** 這個單位現在在的討論點 */
    value: string[];
    onChange: (ids: string[]) => void;
  } = $props();

  let open = $state(false);
  let root = $state<HTMLElement | null>(null);
  let btn = $state<HTMLButtonElement | null>(null);
  let has = $derived(new Set(value));
  const boxes = () => [...(root?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])];
  async function toggle() {
    open = !open;
    if (!open) return;
    await tick();
    const list = boxes();
    (list.find((b) => b.checked) ?? list[0])?.focus();
  }
  function close(focus = true) {
    if (!open) return;
    open = false;
    if (focus) btn?.focus();
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const list = boxes();
    const i = list.indexOf(document.activeElement as HTMLInputElement);
    if (i < 0) return;
    e.preventDefault();
    list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus();
  }
  const set = (id: string, on: boolean) => onChange(points.map((p) => p.id).filter((p) => (p === id ? on : has.has(p))));
</script>

<svelte:window onpointerdown={(e) => open && root && !(e.target instanceof Node && root.contains(e.target)) && close(false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span class="pp" bind:this={root} onkeydown={onKey}>
  <button type="button" class="pp-btn" bind:this={btn} data-point-picker={unit} aria-haspopup="true" aria-expanded={open} aria-label="討論點：這個單位在 {value.length} 個討論點，按下去勾選" onclick={toggle}>
    討論點 <b>{value.length}</b><span class="caret" aria-hidden="true">▾</span>
  </button>
  {#if open}
    <div class="pp-pop" role="group" aria-label="這個單位屬於哪些討論點" data-point-list={unit}>
      {#each points as p, i (p.id)}
        <label class="pp-row"><input type="checkbox" data-point-check={p.id} checked={has.has(p.id)} onchange={(e) => set(p.id, e.currentTarget.checked)} /><span class="n">{i + 1}</span><span class="tx">{p.title}</span></label>
      {/each}
      <p class="pp-note">都不勾：不屬於任何討論點</p>
    </div>
  {/if}
</span>

<style>
  .pp { position: relative; display: inline-flex; }
  .pp-btn { min-height: 32px; padding: 0 10px 0 12px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--rule); border-radius: 999px; background: var(--surface); color: var(--ink); font-size: var(--fs-xs); white-space: nowrap; cursor: pointer; }
  .pp-btn:hover, .pp-btn[aria-expanded='true'] { background: var(--accent-tint); }
  .pp-btn b { font-variant-numeric: tabular-nums; }
  .caret { color: var(--muted); font-size: 10px; }
  .pp-pop { position: absolute; z-index: 20; top: calc(100% + 6px); right: 0; width: min(320px, 86vw); max-height: 320px; overflow-y: auto; padding: 6px; border-radius: 14px; background: var(--surface); box-shadow: 0 0 0 1px var(--rule), 0 12px 32px rgb(0 0 0 / 0.18); }
  .pp-row { min-height: 36px; display: flex; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 8px; font-size: var(--fs-s); cursor: pointer; }
  .pp-row:hover, .pp-row:focus-within { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .pp-row input { flex: none; width: 16px; height: 16px; accent-color: var(--accent); }
  .pp-row .n { flex: none; min-width: 18px; color: var(--muted); font-size: var(--fs-xs); text-align: right; font-variant-numeric: tabular-nums; }
  .pp-row .tx { min-width: 0; }
  .pp-note { margin: 4px 8px 2px; color: var(--muted); font-size: var(--fs-xs); }
</style>
