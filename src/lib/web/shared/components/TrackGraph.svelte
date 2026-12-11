<script lang="ts">
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import type { PointChain } from '#lib/rule/exchanges.ts';
  import { graphPath, layoutGraph, stackGraph, type GraphBox } from '../utils/track-graph.ts';
  import { markSpans } from '#lib/rule/text.ts';
  import { fmtTime } from '#lib/rule/segment.ts';
  import { speakingOrder } from '#lib/rule/turns.ts';
  import type { Sentence } from '#lib/definition/type/unit.ts';
  import type { Who } from '../../util.ts';

  let {
    chain,
    byId,
    who,
    onSeek,
    onReplied,
    refTitle,
    onJump,
    focus,
    fixed = false,
    onLayout,
    onLocate,
    playing = null,
  }: {
    chain: PointChain;
    byId: ReadonlyMap<string, Sentence>;
    who: (id: string) => Who;
    onSeek?: (t: number) => void;
    onReplied?: (units: { id: string; spans: [number, number][] }[]) => void;
    refTitle?: (point: string) => string;
    onJump?: (point: string, unit: string) => void;
    focus?: string | null;
    fixed?: boolean;
    onLayout?: (boxes: ReadonlyMap<string, GraphBox>, size: { w: number; h: number }) => void;
    onLocate?: (id: string) => void;
    playing?: string | null;
  } = $props();

  let refsOf = $derived(
    Map.groupBy(
      (chain.refs ?? [])
        .filter((r) => r.back)
        .filter(
          (r, i, all) =>
            all.findIndex((x) => sg.stackOf.get(x.unit) === sg.stackOf.get(r.unit) && x.point === r.point) === i,
        ),
      (r) => r.unit,
    ),
  );
  let opened = new SvelteSet<string>();
  const toggle = (id: string) => (opened.has(id) ? opened.delete(id) : opened.add(id));
  const arrive = (el: HTMLElement, on: boolean) => {
    if (on && !fixed)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => el.scrollIntoView({ block: 'center', inline: 'center' })),
      );
  };
  let ids = $derived(chain.ids.filter((id) => byId.has(id)));
  let heights = new SvelteMap<string, number>();
  let turnOf = $derived(speakingOrder(byId.values()).turnOf);
  const GAP = 8;
  const MIN_H = 80;
  let sg = $derived(stackGraph({ ids, edges: chain.edges }, (id) => turnOf.get(id) ?? -1));
  const WIDTHS = [340, 300, 270, 240];
  let room = $state(0);
  let graph = $derived({
    ids: sg.stacks.map((st) => st.id),
    edges: sg.edges.map((e) => ({ ...e, spans: [] })),
    layer: sg.layer,
  });
  let W = $derived(
    fixed || !room
      ? WIDTHS[0]
      : (WIDTHS.find((w) => layoutGraph(graph, new Map(), { w }).size.w <= room - 24) ?? WIDTHS.at(-1)!),
  );
  /** 幾個字以上的單位才收起來（大約三行） */
  let LONG = $derived(Math.round((62 * W) / WIDTHS[0]));
  let stackHeights = $derived(
    new Map(
      sg.stacks.map((st) => [
        st.id,
        st.ids.reduce((h, id) => h + (heights.get(id) || MIN_H), 0) + GAP * (st.ids.length - 1),
      ]),
    ),
  );
  let layout = $derived(layoutGraph(graph, stackHeights, { w: W, minH: MIN_H }));
  let boxes = $derived.by(() => {
    const out = new Map<string, GraphBox>();
    for (const st of sg.stacks) {
      const b = layout.boxes.get(st.id);
      if (!b) continue;
      let y = b.y;
      for (const id of st.ids) {
        const h = heights.get(id) || MIN_H;
        out.set(id, { x: b.x, y, w: W, h });
        y += h + GAP;
      }
    }
    return out;
  });
  const linkKey = (e: { from: string; to: string }) => `${e.to}>${e.from}`;
  let edges = $derived(
    sg.edges.flatMap((e) => {
      const a = layout.boxes.get(e.from);
      const b = layout.boxes.get(e.to);
      if (!a || !b) return [];
      const replies = e.links.filter((l) => l.kind === 'reply' && byId.has(l.from) && byId.has(l.to));
      return [
        {
          ...e,
          key: `${e.to}>${e.from}`,
          ...graphPath({ ...a, h: stackHeights.get(e.from) ?? a.h }, b, 32, {
            floor: layout.floor.get(e.from),
            mids: layout.routes.get(`${e.from}>${e.to}`),
          }),
          replies,
          spans: replies.reduce((n, l) => n + l.spans.length, 0),
        },
      ];
    }),
  );

  type Pick = { edge: string } | { node: string };
  let picked = $state<Pick | null>(null);
  export const unpick = () => (picked = null);
  let cur = $derived(picked);
  let activeLinks = $derived.by(() => {
    const c = cur;
    if (!c) return [];
    return 'edge' in c
      ? (edges.find((e) => e.key === c.edge)?.replies ?? [])
      : edges.flatMap((e) => e.replies.filter((l) => l.to === c.node));
  });
  let active = $derived(
    new Set(
      cur && 'edge' in cur
        ? [cur.edge]
        : edges.filter((e) => e.replies.some((l) => activeLinks.includes(l))).map((e) => e.key),
    ),
  );
  let lit = $derived.by(() => {
    const ends = new Set<string>();
    const spans = new Map<string, [number, number][]>();
    for (const l of activeLinks) {
      ends.add(l.from).add(l.to);
      spans.set(l.from, [...(spans.get(l.from) ?? []), ...l.spans]);
    }
    return { ends, spans };
  });
  const nameOf = (id: string) => who(id).displayName;
  const edgeLabel = (e: (typeof edges)[number]) => {
    const p = byId.get(e.from)!;
    const c = byId.get(e.to)!;
    return e.kind === 'setup'
      ? `${nameOf(p.speaker)}為後面的話鋪陳`
      : `${nameOf(c.speaker)}回應${nameOf(p.speaker)}${e.spans ? `的 ${e.spans} 句話` : ''}`;
  };
  const same = (a: Pick | null, b: Pick) =>
    !!a && ('edge' in a ? 'edge' in b && a.edge === b.edge : 'node' in b && a.node === b.node);
  function tap(p: Pick, e: Event) {
    if ((e.target as Element).closest('button, a')) return;
    picked = same(picked, p) ? null : p;
  }
  // 探索頁的畫布自己會叫 unpick（拖曳之後的點擊不算）
  $effect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (picked = null);
    const click = (e: MouseEvent) =>
      !fixed && !(e.target as Element).closest?.('[data-point-unit], .tg-hit, #replied-units') && (picked = null);
    window.addEventListener('keydown', key);
    window.addEventListener('click', click);
    return () => (window.removeEventListener('keydown', key), window.removeEventListener('click', click));
  });
  $effect(() => {
    const by = new Map<string, [number, number][]>();
    for (const l of activeLinks) by.set(l.from, [...(by.get(l.from) ?? []), ...l.spans]);
    const order = [...byId.keys()];
    onReplied?.(
      [...by].map(([id, spans]) => ({ id, spans })).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
    );
  });
  $effect(() => () => onReplied?.([]));
  // 圖比畫面寬時：一開始左右捲到最上面第一個方塊在中間（不然圖的開頭可能在畫面外面）；從別條線跳過來的由 arrive 捲
  let scroller = $state<HTMLElement | null>(null);
  let centred: string | null = null;
  $effect(() => {
    const first =
      ids.length && heights.size >= ids.length
        ? [...boxes.values()].reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a))
        : null;
    if (fixed || !scroller || !first || focus || centred === chain.id) return;
    centred = chain.id;
    scroller.scrollLeft = Math.max(0, first.x + W / 2 - scroller.clientWidth / 2);
  });
  $effect(() => {
    if (onLayout && ids.length && heights.size >= ids.length) onLayout(boxes, layout.size);
  });
  function sized(el: HTMLElement) {
    const ro = new ResizeObserver(() => (room = el.clientWidth));
    ro.observe(el);
    room = el.clientWidth;
    return { destroy: () => ro.disconnect() };
  }
  function measured(el: HTMLElement, id: string) {
    const ro = new ResizeObserver(() => heights.set(id, el.offsetHeight));
    ro.observe(el);
    heights.set(id, el.offsetHeight);
    return { destroy: () => (ro.disconnect(), heights.delete(id)) };
  }
</script>

<div class="tg-wrap" class:fixed>
<div class="tg-scroll" id="track-graph" data-track={chain.id} bind:this={scroller} use:sized>
  <div class="tg" style="width:{layout.size.w}px; height:{layout.size.h}px" class:hovering={active.size > 0}>
    <svg class="tg-lines" width={layout.size.w} height={layout.size.h}>
      <defs>
        <marker id="tg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 L10 5 L0 10 z" /></marker>
      </defs>
      {#each edges as e (e.key)}
        <path class="tg-line" class:setup={e.kind === 'setup'} class:via={e.via} class:on={active.has(e.key)} d={e.d} marker-end="url(#tg-arrow)" />
        {#if e.kind === 'reply'}
          <path
            class="tg-hit"
            data-edge={e.key}
            data-spans={e.spans}
            d={e.d}
            role="button"
            tabindex="0"
            aria-label={edgeLabel(e)}
            onclick={(ev) => tap({ edge: e.key }, ev)}
            onkeydown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), tap({ edge: e.key }, ev))}
          />
        {/if}
      {/each}
    </svg>
    {#each sg.stacks.filter((st) => st.ids.length > 1) as st (st.id)}
      {@const b = layout.boxes.get(st.id)}
      {#if b}<div class="tg-stack" data-stack={st.id} style="left:{b.x - 6}px; top:{b.y - 6}px; width:{W + 12}px; height:{(stackHeights.get(st.id) ?? 0) + 12}px"></div>{/if}
    {/each}
    {#each ids as id (id)}
      {@const u = byId.get(id)!}
      {@const b = boxes.get(id)}
      {@const long = u.text.length > LONG}
      {@const segs = markSpans(u.text, lit.spans.get(id) ?? [])}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <article
        class="tg-node"
        class:dim={active.size > 0 && !lit.ends.has(id)}
        class:arrived={focus === id}
        class:playing={playing === id}
        use:arrive={focus === id}
        data-point-unit={id}
        data-layer={sg.layer[sg.stackOf.get(id) ?? ''] ?? 0}
        data-stack-of={sg.stackOf.get(id)}
        style="left:{b?.x ?? 0}px; top:{b?.y ?? 0}px; width:{W}px; --c:{who(u.speaker).color}"
        use:measured={id}
        class:picked={!!picked && 'node' in picked && picked.node === id}
        onclick={(ev) => tap({ node: id }, ev)}
      >
        <header class="tg-head">
          <span class="who"><span class="dot" style="--c:{who(u.speaker).color}"></span>{nameOf(u.speaker)}</span>
          {#if onSeek}<button class="ts" type="button" data-seek={u.start} aria-label="從 {fmtTime(u.start)} 播放影片" onclick={() => onSeek(u.start)}>{fmtTime(u.start)}</button>{:else}<span class="t">{fmtTime(u.start)}</span>{/if}
          {#if onLocate}<button class="tg-locate" type="button" data-locate={id} aria-label="在逐字稿看" title="在逐字稿看" onclick={() => onLocate(id)}
              ><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h11M2.5 6.5h7M2.5 9.5h11M2.5 12.5h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg></button
            >{/if}
        </header>
        <p class="tg-text" class:clamp={long && !opened.has(id)}>{#each segs as seg, k (k)}{#if seg.on}<mark data-answered-span>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</p>
        {#if long}<button type="button" class="tg-more" data-more={id} aria-expanded={opened.has(id)} onclick={() => toggle(id)}>{opened.has(id) ? '收起' : '全文'}</button>{/if}
        {#if refsOf.get(id)?.length}
          <footer class="tg-refs">
            {#each refsOf.get(id) ?? [] as x (x.other + x.back)}
              {@const o = byId.get(x.other)}
              <button type="button" class="tg-ref" data-ref={x.other} data-ref-point={x.point} data-back={x.back} disabled={!onJump} onclick={() => onJump?.(x.point, x.other)}>
                <span aria-hidden="true">↖</span>
                回頭提：{refTitle?.(x.point) ?? ''}{#if o}<span class="t">{fmtTime(o.start)}</span>{/if}
              </button>
            {/each}
          </footer>
        {/if}
      </article>
    {/each}
  </div>
</div>
</div>

<style>
  .tg-wrap { margin-top: 16px; }
  .tg-scroll { overflow-x: auto; padding: 12px 4px 24px; }
  .tg-wrap.fixed { margin-top: 0; }
  .fixed .tg-scroll { overflow: visible; padding: 0; }
  .tg { position: relative; margin: 0 auto; }
  .tg-lines { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
  .tg-lines marker path { fill: var(--accent); }
  .tg-line { fill: none; stroke: var(--accent); stroke-width: 2; opacity: 0.6; }
  .tg-line.setup { stroke-dasharray: 5 5; opacity: 0.45; }
  .tg-line.via { stroke-dasharray: 2 6; opacity: 0.5; }
  .tg-line.on { stroke-width: 4; opacity: 1; }
  .hovering .tg-line:not(.on) { opacity: 0.15; }
  .tg-hit { fill: none; stroke: transparent; stroke-width: 20; pointer-events: stroke; cursor: pointer; outline: none; }
  .tg-hit:focus-visible { stroke: color-mix(in srgb, var(--accent) 25%, transparent); }
  .tg-stack { position: absolute; z-index: 0; box-sizing: border-box; border-radius: 18px; background: color-mix(in srgb, var(--line) 55%, transparent); }
  .tg-node { position: absolute; z-index: 1; box-sizing: border-box; padding: 12px 14px 14px; border: 1px solid var(--line); border-top: 4px solid var(--c); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); transition: opacity 0.12s; }
  .tg-node.dim { opacity: 0.3; }
  .tg-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: var(--fs-s); }
  .tg-head .who { display: inline-flex; align-items: center; font-weight: 600; }
  .tg-head :global(.ts) { width: auto; }
  .tg-head .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .tg-text { margin: 8px 0 0; font-size: var(--fs-s); line-height: 1.7; }
  .tg-text.clamp { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .tg-more { margin-top: 4px; padding: 2px 0; border: 0; background: transparent; color: var(--accent); font-size: var(--fs-2xs); cursor: pointer; }
  .tg-more:hover { text-decoration: underline; }
  .tg-text mark { padding: 2px 0; border-radius: 3px; background: color-mix(in srgb, var(--accent) 32%, transparent); color: inherit; }
  .tg-node.arrived { outline: 3px solid var(--accent); outline-offset: 2px; }
  .tg-node.playing .who::before { content: '▶'; margin-right: 6px; font-size: 0.7em; color: var(--accent); }
  .tg-locate { margin-left: auto; flex: none; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 50%; background: transparent; color: var(--muted); cursor: pointer; }
  .tg-locate:hover { background: color-mix(in srgb, var(--line) 80%, transparent); color: var(--ink); }
  .tg-refs { margin-top: 10px; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .tg-ref { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 28px; padding: 2px 10px; border: 1px dashed var(--rule); border-radius: 999px; background: transparent; color: var(--muted); font-size: var(--fs-2xs); text-align: left; cursor: pointer; }
  .tg-ref:hover:not(:disabled) { border-color: var(--accent); color: var(--ink); }
  .tg-ref .t { font-variant-numeric: tabular-nums; }
</style>
