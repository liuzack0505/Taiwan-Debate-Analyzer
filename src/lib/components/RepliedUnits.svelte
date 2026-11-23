<script lang="ts">
  import { nearSpans, shareHeights } from '../shared/explore.ts';
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';

  // 「回應的是」：圖上指著的方塊（或線）回應的單位：講者、時間、被回應的那幾句（標出來）和前後各一句。
  // 第 4 步的「討論點」分頁和探索頁的面板都用它，放在原本是清單的那一欄（column，高度固定）。
  // 這一欄的高度放不下時：每個單位分到的高度（shareHeights），文字只留放得下的行數（結尾是「…」）。沒有捲軸
  let {
    replied,
    byId,
    who,
    column,
    fit = true,
  }: {
    replied: { id: string; spans: [number, number][] }[];
    byId: ReadonlyMap<string, Sentence>;
    who: (id: string) => Who;
    /** 放這一塊的那一欄（量它的高度） */
    column: HTMLElement | null;
    /** 文字只留這一欄放得下的行數；這一欄自己會捲（手機的抽屜）就不用（false） */
    fit?: boolean;
  } = $props();

  let shown = $derived(replied.flatMap((r) => (byId.get(r.id) ? [{ ...r, unit: byId.get(r.id)!, segs: nearSpans(byId.get(r.id)!.text, r.spans) }] : [])));
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
  let clamps = $state<(number | null)[]>([]);
  $effect(() => {
    void shown;
    const box = column?.querySelector<HTMLElement>('#replied-units');
    if (!box || !fit) return void (clamps = []);
    const units = [...box.querySelectorAll<HTMLElement>('.ru')];
    const texts = units.map((u) => u.querySelector<HTMLElement>('.ru-text')!);
    const line = texts.map((t) => parseFloat(getComputedStyle(t).lineHeight) || 0);
    const head = units.map((u, i) => u.offsetHeight - texts[i].clientHeight);
    const natural = units.map((_, i) => head[i] + texts[i].scrollHeight);
    // 這一欄的高度（固定的），扣掉留白、標題和間距，剩下的給單位分
    const gap = parseFloat(getComputedStyle(box).rowGap) || 0;
    const over = 16 + 14 + (box.querySelector<HTMLElement>('.ru-h')?.offsetHeight ?? 0) + gap * units.length;
    const got = shareHeights(natural, (column!.clientHeight || window.innerHeight) - over);
    clamps = got.map((h, i) => (h < natural[i] && line[i] ? Math.max(1, Math.floor((h - head[i]) / line[i])) : null));
  });
</script>

{#if shown.length}
  <div class="ru-box" id="replied-units" aria-live="off">
    <p class="ru-h">回應的是</p>
    {#each shown as r, k (r.id)}
      <div class="ru" data-replied-unit={r.id}>
        <p class="ru-who"><span class="dot" style="--c:{who(r.unit.speaker).color}"></span><span class="name">{nameOf(r.unit.speaker)}</span><span class="t">{fmtTime(r.unit.start)}</span></p>
        <p class="ru-text" class:cut={clamps[k] != null} style={clamps[k] != null ? `-webkit-line-clamp:${clamps[k]}; line-clamp:${clamps[k]}` : undefined}>{#each r.segs as seg, n (n)}{#if seg.on}<mark>{seg.text}</mark>{:else if seg.gap}<span class="gap">…</span>{:else}{seg.text}{/if}{/each}</p>
      </div>
    {/each}
  </div>
{/if}

<style>
  .ru-box { display: flex; flex-direction: column; gap: 10px; padding: 6px 8px 8px; }
  .ru-h { margin: 0; color: var(--muted); font-size: var(--fs-2xs); font-weight: 600; }
  .ru { min-height: 0; padding-top: 8px; border-top: 1px solid var(--line); }
  .ru-who { margin: 0 0 4px; display: flex; align-items: center; gap: 6px; font-size: var(--fs-xs); }
  .ru-who .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--c); }
  .ru-who .name { font-weight: 600; }
  .ru-who .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .ru-text { margin: 0; font-size: var(--fs-s); line-height: 1.7; overflow-wrap: anywhere; }
  .ru-text.cut { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
  .ru-text .gap { color: var(--muted); }
  .ru-text mark { padding: 2px 0; border-radius: 3px; background: color-mix(in srgb, var(--accent) 32%, transparent); color: inherit; }
</style>
