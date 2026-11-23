<script lang="ts">
  import type { Snippet } from 'svelte';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import type { PointChain } from '../shared/exchanges.ts';
  import { graphPath, layoutGraph, markSpans, stackGraph, type EdgeDetail, type GraphBox, type TreeRow } from '../shared/explore.ts';
  import { VERDICT_ICONS } from '../shared/labels.ts';
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';

  // 一條討論線畫成圖：一個方塊是一個單位（全文都看得到），一條線是一個回應（從被回應的單位到回應的單位），虛線是鋪陳。
  // 一個單位裡不同的問題被不同的單位回應：它下面有幾個方塊。一個單位回應兩個單位：它上面有兩條線。
  // 滑鼠移到一條線（或回應的方塊）上：被回應的那幾句在上面的方塊裡標出來，其他的方塊變淡。
  // 方塊先只顯示開頭三行，按「全文」打開；有線被標出來時，收著的方塊從被回應的那一句開始顯示。
  // 一個單位回頭提別條線的話（或別條線後來回來講它）：方塊下面有一個按鈕，按了到那條線的那個方塊。
  // 圖沒有自己的上下捲動（整頁只有一個捲軸）；圖比畫面寬時才左右捲。
  // 指著的方塊（或線）回應的話不在畫面裡時：圖的最上面浮出一條「回應的是」，寫那段話（講者、時間、被回應的那幾句），按了捲到那個方塊。
  // 只依傳進來的資料畫；回答判斷（foot）由用的地方給
  let {
    chain,
    byId,
    rows,
    who,
    L,
    detailOf,
    onSeek,
    foot,
    refTitle,
    onJump,
    focus,
  }: {
    chain: PointChain;
    byId: ReadonlyMap<string, Sentence>;
    /** chainTree 的列：每個單位的反應的種類、放在它那裡的回答判斷 */
    rows: TreeRow[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    /** 一條回應的線的說明（回答判斷、反應的種類） */
    detailOf: (child: Sentence, parent: Sentence) => EdgeDetail;
    onSeek?: (t: number) => void;
    foot?: Snippet<[TreeRow]>;
    /** 別條討論線的標題（給「回頭提」的按鈕） */
    refTitle?: (point: string) => string;
    /** 按了「回頭提」的按鈕：到那條線的那個單位 */
    onJump?: (point: string, unit: string) => void;
    /** 一開始捲到、標出來的單位（從別條線跳過來的） */
    focus?: string | null;
  } = $props();

  // 回答判斷放在問題的方塊（每位候選人一個），不放在回應的方塊：一段話一次回答好幾個問題時才看得出哪個判斷是哪一題的
  let rowOf = $derived.by(() => {
    const byQuestion = Map.groupBy(rows.flatMap((r) => r.verdicts), (v) => v.question);
    return new Map(rows.map((r) => [r.id, { ...r, verdicts: byQuestion.get(r.id) ?? [] }]));
  });
  // 只放「回頭提」（這個單位回應別的討論點裡的話）；同一疊到同一個討論點只留一個按鈕
  let refsOf = $derived(Map.groupBy((chain.refs ?? []).filter((r) => r.back).filter((r, i, all) => all.findIndex((x) => sg.stackOf.get(x.unit) === sg.stackOf.get(r.unit) && x.point === r.point) === i), (r) => r.unit));
  let opened = new SvelteSet<string>();
  const toggle = (id: string) => (opened.has(id) ? opened.delete(id) : opened.add(id));
  // 收著的方塊要顯示的文字：有被標出來的句子時從第一句開始（前面用「…」），標記的位置跟著移
  const shown = (id: string, text: string, spans: [number, number][]) => {
    const start = !opened.has(id) && text.length > LONG && spans.length ? Math.min(...spans.map((x) => x[0])) : 0;
    return { lead: start > 0, segs: markSpans(text.slice(start), spans.map(([a, b]) => [a - start, b - start] as [number, number])) };
  };
  const arrive = (el: HTMLElement, on: boolean) => {
    if (on) requestAnimationFrame(() => requestAnimationFrame(() => el.scrollIntoView({ block: 'center', inline: 'center' })));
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
  let W = $derived(!room ? WIDTHS[0] : (WIDTHS.find((w) => layoutGraph(graph, new Map(), { w }).size.w <= room - 24) ?? WIDTHS.at(-1)!));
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
      // 線上的標記：這條線代表的回應裡，不一樣的回答判斷和反應
      const tags = new Map<string, EdgeDetail>();
      for (const l of replies) {
        const d = detailOf(byId.get(l.to)!, byId.get(l.from)!);
        if (d.answered) tags.set(`a:${d.answered}`, d);
        else if (d.reaction) tags.set(`r:${d.reaction}`, d);
      }
      return [{ ...e, key: `${e.to}>${e.from}`, ...graphPath({ ...a, h: stackHeights.get(e.from) ?? a.h }, b, 32, { floor: layout.floor.get(e.from), mids: layout.routes.get(`${e.from}>${e.to}`) }), replies, tags: [...tags.values()], spans: replies.reduce((n, l) => n + l.spans.length, 0) }];
    }),
  );

  // 標出來的回應：滑鼠在一條線上就是那條線代表的每個回應；在一個方塊上就是它往上的每個回應
  let hoverEdge = $state<string | null>(null);
  let hoverNode = $state<string | null>(null);
  let activeLinks = $derived(hoverEdge ? (edges.find((e) => e.key === hoverEdge)?.replies ?? []) : hoverNode ? edges.flatMap((e) => e.replies.filter((l) => l.to === hoverNode)) : []);
  let active = $derived(new Set(hoverEdge ? [hoverEdge] : edges.filter((e) => e.replies.some((l) => activeLinks.includes(l))).map((e) => e.key)));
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
  // 「回應的是」：最後指著的那些回應裡，被回應的方塊不在畫面裡的。滑鼠離開後留一下（才按得到）；觸控留到指別的地方
  let canvas = $state<HTMLElement | null>(null);
  let held = $state<typeof activeLinks>([]);
  let moved = $state(0);
  let flash = $state<string | null>(null);
  let overStrip = false;
  let drop: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (activeLinks.length) (clearTimeout(drop), (held = activeLinks));
  });
  const release = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(drop);
    drop = setTimeout(() => !overStrip && (held = []), 900);
  };
  $effect(() => {
    let raf = 0;
    const on = () => (raf ||= requestAnimationFrame(() => ((raf = 0), moved++)));
    window.addEventListener('scroll', on, { passive: true, capture: true });
    window.addEventListener('resize', on, { passive: true });
    return () => (window.removeEventListener('scroll', on, { capture: true }), window.removeEventListener('resize', on), cancelAnimationFrame(raf), clearTimeout(drop));
  });
  let away = $derived.by(() => {
    void moved;
    if (!canvas || !held.length) return [];
    const base = canvas.getBoundingClientRect();
    const out = new Map<string, { id: string; up: boolean; spans: [number, number][] }>();
    for (const l of held) {
      const b = boxes.get(l.from);
      if (!b) continue;
      const top = base.top + b.y;
      const up = top + b.h < 140; // 上面有固定的頁首
      if (!up && top <= window.innerHeight - 48) continue;
      const had = out.get(l.from);
      if (had) had.spans.push(...l.spans);
      else out.set(l.from, { id: l.from, up, spans: [...l.spans] });
    }
    return [...out.values()];
  });
  // 條上寫的字：被回應的那幾句；沒有標句子就寫開頭
  const quote = (text: string, spans: [number, number][]) => {
    const parts = [...spans].sort((a, b) => a[0] - b[0]).map(([a, b]) => text.slice(a, b).trim()).filter(Boolean);
    return parts.length ? [...new Set(parts)].join(' … ') : text;
  };
  const goTo = (id: string) => {
    canvas?.querySelector<HTMLElement>(`[data-point-unit="${id}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    flash = id;
    held = [];
    setTimeout(() => flash === id && (flash = null), 2500);
  };
  // 圖比畫面寬時：一開始左右捲到最上面第一個方塊在中間（不然圖的開頭可能在畫面外面）；從別條線跳過來的由 arrive 捲
  let scroller = $state<HTMLElement | null>(null);
  let centred: string | null = null;
  $effect(() => {
    const first = ids.length && heights.size >= ids.length ? [...boxes.values()].reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a)) : null;
    if (!scroller || !first || focus || centred === chain.id) return;
    centred = chain.id;
    scroller.scrollLeft = Math.max(0, first.x + W / 2 - scroller.clientWidth / 2);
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

<svelte:window onkeydown={(e) => e.key === 'Escape' && (held = [])} />
<div class="tg-wrap">
<div class="tg-pin">
  {#if away.length}
    <div class="tg-ctx" id="replied-strip" role="group" aria-label="回應的是（不在畫面裡的段落）" onpointerenter={() => (overStrip = true)} onpointerleave={() => ((overStrip = false), (held = []))}>
      <span class="tg-ctx-h">回應的是</span>
      {#each away as p (p.id)}
        {@const u = byId.get(p.id)!}
        <button type="button" class="tg-ctx-row" data-replied={p.id} aria-label="捲到{nameOf(u.speaker)} {fmtTime(u.start)} 的這段話" onclick={() => goTo(p.id)}>
          <span class="who"><span class="dot" style="--c:{who(u.speaker).color}"></span>{nameOf(u.speaker)}</span>
          <span class="t">{fmtTime(u.start)}</span>
          <span class="q">{quote(u.text, p.spans)}</span>
          <span class="go" aria-hidden="true">{p.up ? '↑' : '↓'}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
<div class="tg-scroll" id="track-graph" data-track={chain.id} bind:this={scroller} use:sized>
  <div class="tg" bind:this={canvas} style="width:{layout.size.w}px; height:{layout.size.h}px" class:hovering={active.size > 0}>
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
            onpointerenter={() => (hoverEdge = e.key)}
            onpointerleave={(e) => ((hoverEdge = null), release(e))}
            onfocus={() => (hoverEdge = e.key)}
            onblur={() => (hoverEdge = null)}
          />
        {/if}
      {/each}
    </svg>
    {#each edges as e (e.key)}
      {#if e.tags.length}
        <span class="tg-tag" role="presentation" class:on={active.has(e.key)} data-edge-tag={e.key} style="left:{e.mid.x}px; top:{e.mid.y}px" onpointerenter={() => (hoverEdge = e.key)} onpointerleave={() => (hoverEdge = null)}>
          {#each e.tags as d, k (k)}{#if k}<span class="sep" aria-hidden="true">·</span>{/if}{#if d.answered}<i class="vd-ico" data-answered={d.answered} aria-hidden="true">{VERDICT_ICONS[d.answered] ?? ''}</i>{L('answered', d.answered)}{:else}{L('reaction', d.reaction!)}{/if}{/each}
        </span>
      {/if}
    {/each}
    {#each sg.stacks.filter((st) => st.ids.length > 1) as st (st.id)}
      {@const b = layout.boxes.get(st.id)}
      {#if b}<div class="tg-stack" data-stack={st.id} style="left:{b.x - 6}px; top:{b.y - 6}px; width:{W + 12}px; height:{(stackHeights.get(st.id) ?? 0) + 12}px"></div>{/if}
    {/each}
    {#each ids as id (id)}
      {@const u = byId.get(id)!}
      {@const r = rowOf.get(id)}
      {@const b = boxes.get(id)}
      {@const long = u.text.length > LONG}
      {@const view = shown(id, u.text, lit.spans.get(id) ?? [])}
      <article
        class="tg-node"
        class:dim={active.size > 0 && !lit.ends.has(id)}
        class:arrived={focus === id || flash === id}
        use:arrive={focus === id}
        data-point-unit={id}
        data-layer={sg.layer[sg.stackOf.get(id) ?? ''] ?? 0}
        data-stack-of={sg.stackOf.get(id)}
        style="left:{b?.x ?? 0}px; top:{b?.y ?? 0}px; width:{W}px; --c:{who(u.speaker).color}"
        use:measured={id}
        onpointerenter={() => (hoverNode = id)}
        onpointerleave={(e) => ((hoverNode = null), release(e))}
      >
        <header class="tg-head">
          <span class="who"><span class="dot" style="--c:{who(u.speaker).color}"></span>{nameOf(u.speaker)}</span>
          {#if onSeek}<button class="ts" type="button" data-seek={u.start} aria-label="從 {fmtTime(u.start)} 播放影片" onclick={() => onSeek(u.start)}>{fmtTime(u.start)}</button>{:else}<span class="t">{fmtTime(u.start)}</span>{/if}
          {#if r?.reaction}<span class="reaction" data-reaction={r.reaction}>{L('reaction', r.reaction)}</span>{/if}
        </header>
        <p class="tg-text" class:clamp={long && !opened.has(id)}>{#if view.lead}…{/if}{#each view.segs as seg, k (k)}{#if seg.on}<mark data-answered-span>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</p>
        {#if long}<button type="button" class="tg-more" data-more={id} aria-expanded={opened.has(id)} onclick={() => toggle(id)}>{opened.has(id) ? '收起' : '全文'}</button>{/if}
        {#if foot && r?.verdicts.length}<footer class="tg-foot">{@render foot(r)}</footer>{/if}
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
  .tg-pin { position: sticky; top: 64px; z-index: 6; height: 0; }
  .tg-ctx { position: absolute; top: 0; left: 50%; transform: translateX(-50%); box-sizing: border-box; width: min(640px, 100%); display: flex; flex-direction: column; gap: 4px; padding: 8px 10px 10px; border: 1px solid var(--accent); border-radius: 14px; background: var(--surface); box-shadow: 0 8px 28px rgb(0 0 0 / 0.18); }
  .tg-ctx-h { color: var(--muted); font-size: var(--fs-2xs); font-weight: 600; }
  .tg-ctx-row { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; align-items: baseline; gap: 8px; min-height: 32px; padding: 4px 8px; border: 0; border-radius: 8px; background: transparent; color: inherit; font: inherit; font-size: var(--fs-s); text-align: left; cursor: pointer; }
  .tg-ctx-row:hover, .tg-ctx-row:focus-visible { background: var(--accent-tint); }
  .tg-ctx-row .who { display: inline-flex; align-items: center; font-weight: 600; white-space: nowrap; }
  .tg-ctx-row .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .tg-ctx-row .q { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; line-height: 1.6; }
  .tg-ctx-row .go { color: var(--accent); font-weight: 600; }
  .tg-scroll { overflow-x: auto; padding: 12px 4px 24px; }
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
  .tg-tag { position: absolute; z-index: 2; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 4px; padding: 1px 9px; border: 1px solid var(--rule); border-radius: 999px; background: var(--surface); font-size: var(--fs-2xs); white-space: nowrap; }
  .tg-tag.on { border-color: var(--accent); }
  .tg-tag .sep { color: var(--muted); }
  .tg-stack { position: absolute; z-index: 0; box-sizing: border-box; border-radius: 18px; background: color-mix(in srgb, var(--line) 55%, transparent); }
  .hovering .tg-tag:not(.on) { opacity: 0.25; }
  .tg-node { position: absolute; z-index: 1; box-sizing: border-box; padding: 12px 14px 14px; border: 1px solid var(--line); border-top: 4px solid var(--c); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); transition: opacity 0.12s; }
  .tg-node.dim { opacity: 0.3; }
  .tg-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: var(--fs-s); }
  .tg-head .who { display: inline-flex; align-items: center; font-weight: 600; }
  .tg-head :global(.ts) { width: auto; }
  .tg-head .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .reaction { padding: 1px 8px; border: 1px solid var(--rule); border-radius: 6px; color: var(--muted); font-size: var(--fs-2xs); }
  .tg-text { margin: 8px 0 0; font-size: var(--fs-s); line-height: 1.7; }
  .tg-text.clamp { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .tg-more { margin-top: 4px; padding: 2px 0; border: 0; background: transparent; color: var(--accent); font-size: var(--fs-2xs); cursor: pointer; }
  .tg-more:hover { text-decoration: underline; }
  .tg-text mark { padding: 2px 0; border-radius: 3px; background: color-mix(in srgb, var(--accent) 32%, transparent); color: inherit; }
  .tg-foot { margin-top: 8px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .tg-node.arrived { outline: 3px solid var(--accent); outline-offset: 2px; }
  .tg-refs { margin-top: 10px; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .tg-ref { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 28px; padding: 2px 10px; border: 1px dashed var(--rule); border-radius: 999px; background: transparent; color: var(--muted); font-size: var(--fs-2xs); text-align: left; cursor: pointer; }
  .tg-ref:hover:not(:disabled) { border-color: var(--accent); color: var(--ink); }
  .tg-ref .t { font-variant-numeric: tabular-nums; }
</style>
