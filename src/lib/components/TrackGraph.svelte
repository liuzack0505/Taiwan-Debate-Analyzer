<script lang="ts">
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import type { PointChain } from '../shared/exchanges.ts';
  import { graphPath, layoutGraph, markSpans, stackGraph, type GraphBox } from '../shared/explore.ts';
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';

  // 一條討論線畫成圖：一個方塊是一個單位（全文都看得到），一條線是一個回應（從被回應的單位到回應的單位），虛線是鋪陳。
  // 一個單位裡不同的問題被不同的單位回應：它下面有幾個方塊。一個單位回應兩個單位：它上面有兩條線。
  // 滑鼠移到一條線（或回應的方塊）上：被回應的那幾句在上面的方塊裡標出來，其他的方塊變淡。
  // 方塊先只顯示開頭三行，按「全文」打開。
  // 一個單位回頭提別條線的話（或別條線後來回來講它）：方塊下面有一個按鈕，按了到那條線的那個方塊。
  // 圖沒有自己的上下捲動（整頁只有一個捲軸）；圖比畫面寬時才左右捲。
  // 指著的方塊（或線）回應的單位告訴用的地方（onReplied）：討論點分頁把它們寫在左邊那一欄。
  // 觸控：點一下方塊或線就選它，效果和滑鼠指著一樣，手指離開還留著
  // 探索頁把圖放在可以移動、縮放的畫布上（fixed）：方塊固定最寬、圖自己不捲也不捲進畫面（畫布來移），
  // 量好的方塊位置告訴探索頁（onLayout），每個方塊多一個「在逐字稿看」的圖示按鈕（onLocate），正在播的單位有記號（playing）
  // 只依傳進來的資料畫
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
    /** 滑鼠指著（或鍵盤聚焦）的方塊或線回應的單位（依時間）和被回應的那幾句；沒有指著是空的 */
    onReplied?: (units: { id: string; spans: [number, number][] }[]) => void;
    /** 別條討論線的標題（給「回頭提」的按鈕） */
    refTitle?: (point: string) => string;
    /** 按了「回頭提」的按鈕：到那條線的那個單位 */
    onJump?: (point: string, unit: string) => void;
    /** 一開始捲到、標出來的單位（從別條線跳過來的） */
    focus?: string | null;
    /** 在畫布上：方塊固定最寬，圖自己不左右捲、不把方塊捲進畫面 */
    fixed?: boolean;
    /** 每個方塊都量好之後（和之後每次變動）：方塊的位置（圖的左上角是 0, 0）和圖的大小 */
    onLayout?: (boxes: ReadonlyMap<string, GraphBox>, size: { w: number; h: number }) => void;
    /** 按了方塊上「在逐字稿看」的按鈕；沒有給就沒有按鈕 */
    onLocate?: (id: string) => void;
    /** 影片正在播的單位 */
    playing?: string | null;
  } = $props();

  // 只放「回頭提」（這個單位回應別的討論點裡的話）；同一疊到同一個討論點只留一個按鈕
  let refsOf = $derived(Map.groupBy((chain.refs ?? []).filter((r) => r.back).filter((r, i, all) => all.findIndex((x) => sg.stackOf.get(x.unit) === sg.stackOf.get(r.unit) && x.point === r.point) === i), (r) => r.unit));
  let opened = new SvelteSet<string>();
  const toggle = (id: string) => (opened.has(id) ? opened.delete(id) : opened.add(id));
  const arrive = (el: HTMLElement, on: boolean) => {
    if (on && !fixed) requestAnimationFrame(() => requestAnimationFrame(() => el.scrollIntoView({ block: 'center', inline: 'center' })));
  };
  let ids = $derived(chain.ids.filter((id) => byId.has(id)));
  let heights = new SvelteMap<string, number>();
  // 輪次：同一個人連著說的單位是一輪（從全部的單位算）
  let turnOf = $derived.by(() => {
    const out = new Map<string, number>();
    let t = -1;
    let prev: string | null = null;
    for (const u of byId.values()) {
      if (u.speaker !== prev) (t++, (prev = u.speaker));
      out.set(u.id, t);
    }
    return out;
  });
  const GAP = 8;
  const MIN_H = 80;
  let sg = $derived(stackGraph({ ids, edges: chain.edges }, (id) => turnOf.get(id) ?? -1));
  // 方塊的寬度：圖比畫面寬時用窄一點的方塊，窄到最窄還是放不下才要左右捲
  const WIDTHS = [340, 300, 270, 240];
  let room = $state(0);
  let graph = $derived({ ids: sg.stacks.map((st) => st.id), edges: sg.edges.map((e) => ({ ...e, spans: [] })), layer: sg.layer });
  let W = $derived(fixed || !room ? WIDTHS[0] : (WIDTHS.find((w) => layoutGraph(graph, new Map(), { w }).size.w <= room - 24) ?? WIDTHS.at(-1)!));
  /** 幾個字以上的單位才收起來（大約三行） */
  let LONG = $derived(Math.round((62 * W) / WIDTHS[0]));
  let stackHeights = $derived(new Map(sg.stacks.map((st) => [st.id, st.ids.reduce((h, id) => h + (heights.get(id) || MIN_H), 0) + GAP * (st.ids.length - 1)])));
  let layout = $derived(layoutGraph(graph, stackHeights, { w: W, minH: MIN_H }));
  // 每個單位的方塊：在它那一疊裡由上到下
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
      return [{ ...e, key: `${e.to}>${e.from}`, ...graphPath({ ...a, h: stackHeights.get(e.from) ?? a.h }, b, 32, { floor: layout.floor.get(e.from), mids: layout.routes.get(`${e.from}>${e.to}`) }), replies, spans: replies.reduce((n, l) => n + l.spans.length, 0) }];
    }),
  );

  // 標出來的回應：滑鼠在一條線上就是那條線代表的每個回應；在一個方塊上就是它往上的每個回應
  let hoverEdge = $state<string | null>(null);
  let hoverNode = $state<string | null>(null);
  // 觸控（手指、筆）沒有「指著」：點一下方塊或線就選它（picked），手指離開還留著；再點一下、點空白、Esc 或換討論點才取消。
  // 現在的那一個：滑鼠指著的線，不然指著的方塊，不然選了的那個；標記、變淡和 onReplied 都看它
  type Pick = { edge: string } | { node: string };
  let picked = $state<Pick | null>(null);
  export const unpick = () => (picked = null);
  let cur = $derived<Pick | null>(hoverEdge ? { edge: hoverEdge } : hoverNode ? { node: hoverNode } : picked);
  let activeLinks = $derived.by(() => {
    const c = cur;
    if (!c) return [];
    return 'edge' in c ? (edges.find((e) => e.key === c.edge)?.replies ?? []) : edges.flatMap((e) => e.replies.filter((l) => l.to === c.node));
  });
  let active = $derived(new Set(cur && 'edge' in cur ? [cur.edge] : edges.filter((e) => e.replies.some((l) => activeLinks.includes(l))).map((e) => e.key)));
  let lit = $derived.by(() => {
    const ends = new Set<string>();
    const spans = new Map<string, [number, number][]>();
    for (const l of activeLinks) {
      ends.add(l.from).add(l.to);
      spans.set(l.from, [...(spans.get(l.from) ?? []), ...l.spans]);
    }
    return { ends, spans };
  });
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
  const edgeLabel = (e: (typeof edges)[number]) => {
    const p = byId.get(e.from)!;
    const c = byId.get(e.to)!;
    return e.kind === 'setup' ? `${nameOf(p.speaker)}為後面的話鋪陳` : `${nameOf(c.speaker)}回應${nameOf(p.speaker)}${e.spans ? `的 ${e.spans} 句話` : ''}`;
  };
  // 被回應的單位告訴用的地方（滑鼠指著的，或觸控選了的）；離開、取消或換討論點就清掉
  // touch：最後一個指標是手指或筆。這時候不設「指著」（手指一離開就沒了），由接下來的點擊選（tap）
  let touch = $state(false);
  const enter = (e: Event) => (touch = ['touch', 'pen'].includes((e as PointerEvent).pointerType));
  const same = (a: Pick | null, b: Pick) => !!a && ('edge' in a ? 'edge' in b && a.edge === b.edge : 'node' in b && a.node === b.node);
  function tap(p: Pick, e: Event) {
    if (!touch || (e.target as Element).closest('button, a')) return;
    picked = same(picked, p) ? null : p;
  }
  // 點圖上空白的地方：取消
  function tapBackground(e: Event) {
    if (!(e.target as Element).closest('[data-point-unit], .tg-hit')) picked = null;
  }
  $effect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (picked = null);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  $effect(() => {
    const by = new Map<string, [number, number][]>();
    for (const l of activeLinks) by.set(l.from, [...(by.get(l.from) ?? []), ...l.spans]);
    const order = [...byId.keys()];
    onReplied?.([...by].map(([id, spans]) => ({ id, spans })).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
  });
  $effect(() => () => onReplied?.([]));
  // 圖比畫面寬時：一開始左右捲到最上面第一個方塊在中間（不然圖的開頭可能在畫面外面）；從別條線跳過來的由 arrive 捲
  let scroller = $state<HTMLElement | null>(null);
  let centred: string | null = null;
  $effect(() => {
    const first = ids.length && heights.size >= ids.length ? [...boxes.values()].reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a)) : null;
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
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="tg" style="width:{layout.size.w}px; height:{layout.size.h}px" class:hovering={active.size > 0} onclick={tapBackground}>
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
            onpointerenter={(ev) => (enter(ev), !touch && (hoverEdge = e.key))}
            onpointerleave={() => (hoverEdge = null)}
            onclick={(ev) => tap({ edge: e.key }, ev)}
            onfocus={() => ((touch = false), (hoverEdge = e.key))}
            onblur={() => (hoverEdge = null)}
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
        onpointerenter={(ev) => (enter(ev), !touch && (hoverNode = id))}
        onpointerleave={() => (hoverNode = null)}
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
