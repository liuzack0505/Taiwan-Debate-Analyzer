<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { app } from '../../client/app.svelte.ts';
  import { buildChains } from '../../shared/exchanges.ts';
  import { centerOn, chainRows, edgeDetail, fitView, paragraphs, preview, zoomAt, type EdgeDetail, type Rect, type Size, type View } from '../../shared/explore.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import Exchanges from '../Exchanges.svelte';
  import Stats from '../Stats.svelte';
  import ChainPanel from './ChainPanel.svelte';
  import ExploreArticle from './ExploreArticle.svelte';
  import ExploreCanvas from './ExploreCanvas.svelte';
  import ExploreConclusion from './ExploreConclusion.svelte';
  import ExploreMinimap from './ExploreMinimap.svelte';

  // 探索頁：全螢幕的畫布。中間是整篇逐字稿（像文章），上面是統計，右邊是結論；左上角浮著回應鏈卡片（一次一條），右下是小地圖。
  // 選一條鏈：標出它的單位、畫出每個單位到它回應的單位的連線，滑鼠移到連線上看這條連線的說明。
  // 點一項主張：標出它依據的單位，從主張畫線過去。這一頁只讀，不改任何資料
  let { runId, title }: { runId: string; title: string } = $props();

  // ---- 資料 ----
  let byId = $derived(new Map(app.sentences.map((s) => [s.id, s])));
  let paras = $derived(paragraphs(app.sentences, app.sections));
  let built = $derived(buildChains(app.sentences, app.parentOf));
  let rows = $derived(chainRows(built.chains, byId, app.judgmentKeys, app.judgmentOf));
  const fnOf = (id: string) => app.eff(id);
  const nameOf = (id: string) => {
    const w = app.who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };

  // ---- 選了什麼 ----
  type Sel = { kind: 'chain'; id: string } | { kind: 'idea'; key: string } | null;
  let selected = $state<Sel>(null);
  let focusId = $state<string | null>(null);
  let ideaAt = $state(0);
  let chainId = $derived(selected?.kind === 'chain' ? selected.id : null);
  let chain = $derived(chainId ? (built.chains.find((c) => c.id === chainId) ?? null) : null);
  let chainUnits = $derived(chain ? chain.ids.flatMap((id) => byId.get(id) ?? []) : []);
  function ideaOf(key: string) {
    const [cid, di, ii] = key.split('|');
    const idea = app.summary?.candidates.find((c) => c.id === cid)?.directions[Number(di)]?.ideas[Number(ii)];
    return idea ? { text: idea.text, ids: idea.sentenceIds.filter((id) => byId.has(id)) } : null;
  }
  let idea = $derived(selected?.kind === 'idea' ? ideaOf(selected.key) : null);
  let lit = $derived<ReadonlySet<string> | null>(chain ? new Set(chain.ids) : idea ? new Set(idea.ids) : null);

  // ---- 畫布：視角、量好的位置 ----
  let view = $state<View>({ x: 0, y: 0, k: 1 });
  let canvas = $state<ReturnType<typeof ExploreCanvas> | null>(null);
  let viewport = $state<HTMLDivElement | null>(null);
  let layout = $state<HTMLDivElement | null>(null);
  let vp = $state<Size>({ w: 1, h: 1 });
  let world = $state<Size>({ w: 1, h: 1 });
  let unitBox = $state(new Map<string, Rect>());
  let ideaBox = $state(new Map<string, Rect>());
  let paraBox = $state<{ id: string; speaker: string; heading?: string; rect: Rect }[]>([]);
  let article = $state<Rect>({ x: 0, y: 0, w: 720, h: 1 });
  let ready = $state(false);
  let panelOpen = $state(true);
  // 回應鏈卡片展開時蓋住畫布左邊：移到某個單位時，文章放在卡片右邊的空間置中
  let leftCover = $derived(panelOpen && vp.w > 1000 ? 372 : 0);
  const centerIn = (r: Rect, minK: number) => {
    const v = centerOn(view, r, { w: vp.w - leftCover, h: vp.h }, { minK, max: limits.max });
    return { ...v, x: v.x + leftCover };
  };

  let fitK = $derived(fitView({ x: 0, y: 0, w: world.w, h: world.h }, vp, { max: 1 }).k);
  let limits = $derived({ min: Math.min(0.5, fitK * 0.9), max: 2.5 });

  // 量每個單位（第一行）、段落、主張和文章欄在畫布上的位置；換版面寬度、字型載入或內容變了才需要再量
  function measure() {
    if (!layout) return;
    const base = layout.getBoundingClientRect();
    const k = view.k;
    const toWorld = (r: DOMRect): Rect => ({ x: (r.left - base.left) / k, y: (r.top - base.top) / k, w: r.width / k, h: r.height / k });
    const units = new Map<string, Rect>();
    for (const el of layout.querySelectorAll<HTMLElement>('[data-unit]')) {
      const r = el.getClientRects()[0];
      if (r) units.set(el.dataset.unit!, toWorld(r));
    }
    const ideas = new Map<string, Rect>();
    for (const el of layout.querySelectorAll<HTMLElement>('[data-idea]')) ideas.set(el.dataset.idea!, toWorld(el.getBoundingClientRect()));
    paraBox = [...layout.querySelectorAll<HTMLElement>('[data-para]')].map((el) => {
      const p = paras.find((x) => x.id === el.dataset.para);
      return { id: el.dataset.para!, speaker: el.dataset.speaker!, heading: p?.heading, rect: toWorld(el.getBoundingClientRect()) };
    });
    const a = layout.querySelector('#ex-article');
    if (a) article = toWorld(a.getBoundingClientRect());
    unitBox = units;
    ideaBox = ideas;
    world = { w: layout.offsetWidth, h: layout.offsetHeight };
  }

  onMount(() => {
    const ro = new ResizeObserver(() => {
      if (viewport) vp = { w: viewport.clientWidth, h: viewport.clientHeight };
      measure();
    });
    if (viewport) ro.observe(viewport);
    if (layout) ro.observe(layout);
    void document.fonts?.ready.then(() => measure());
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', key);
    return () => {
      ro.disconnect();
      window.removeEventListener('keydown', key);
    };
  });
  // 內容變了（打開這一筆、摘要）就重新量；第一次量好之後，把文章的寬度放進視窗、從最上面開始
  $effect(() => {
    void paras;
    void app.summary;
    void tick().then(() => {
      measure();
      if (!ready && viewport && world.w > 1) {
        vp = { w: viewport.clientWidth, h: viewport.clientHeight };
        const k = Math.min(1, (vp.w - 48) / world.w);
        view = { k, x: (vp.w - world.w * k) / 2, y: 24 };
        ready = true;
      }
    });
  });

  // ---- 移動 ----
  const unitRect = (id: string): Rect | null => {
    const b = unitBox.get(id);
    return b ? { x: article.x, w: article.w, y: b.y, h: b.h } : null; // 水平置中在文章欄
  };
  function goToUnit(id: string) {
    const r = unitRect(id);
    if (r) canvas?.animateTo(centerIn(r, 0.9));
  }
  function goToIdeaUnit(id: string) {
    const b = unitBox.get(id);
    const c = layout?.querySelector('#ex-conclusion');
    if (!b || !c) return;
    const right = article.x + article.w + 120 + 440;
    const w = right - article.x;
    canvas?.animateTo(centerIn({ x: article.x, w, y: b.y, h: b.h }, Math.min(0.9, (vp.w - leftCover - 40) / w)));
  }
  const fitAll = () => canvas?.animateTo(fitView({ x: 0, y: 0, w: world.w, h: world.h }, vp, { max: 1 }));
  const zoomBy = (f: number) => canvas?.animateTo(zoomAt(view, { x: vp.w / 2, y: vp.h / 2 }, f, limits), 180);

  // ---- 選擇 ----
  // 點主張之前的視角：取消這項主張時移回去（回到結論那裡），不停在最後看的那一句
  let ideaReturn = $state<View | null>(null);
  // 取消：選的是主張就移回點它的地方；選的是鏈就只取消選擇
  function cancel() {
    const back = selected?.kind === 'idea' ? ideaReturn : null;
    clear();
    if (back) canvas?.animateTo(back);
  }
  function clear() {
    selected = null;
    focusId = null;
    hover = null;
    ideaReturn = null;
  }
  // 從清單選一條鏈：移到它的第一個單位
  function selectChain(id: string) {
    selected = { kind: 'chain', id };
    focusId = id;
    hover = null;
    goToUnit(id);
  }
  // 點文章裡的單位：在鏈裡就選那條鏈（畫布不動）；不在鏈裡就只標成焦點
  function clickUnit(id: string) {
    const c = built.chainOf.get(id);
    selected = c ? { kind: 'chain', id: c } : null;
    focusId = id;
    hover = null;
  }
  // 清單裡點鏈的一個單位：移到那個單位
  function chainUnit(id: string) {
    focusId = id;
    goToUnit(id);
  }
  function selectIdea(key: string) {
    if (selected?.kind === 'idea' && selected.key === key) return cancel();
    if (selected?.kind !== 'idea') ideaReturn = { ...view }; // 換另一項主張時，還是回到第一次點的地方
    selected = { kind: 'idea', key };
    hover = null;
    ideaAt = 0;
    const first = ideaOf(key)?.ids[0];
    focusId = first ?? null;
    if (first) goToIdeaUnit(first);
  }
  function stepIdea(by: number) {
    if (!idea?.ids.length) return;
    ideaAt = Math.min(idea.ids.length - 1, Math.max(0, ideaAt + by));
    focusId = idea.ids[ideaAt];
    goToIdeaUnit(focusId);
  }

  // ---- 連線 ----
  type Edge = { key: string; d: string; mid: { x: number; y: number }; detail?: EdgeDetail; unit?: string };
  let edges = $derived.by<Edge[]>(() => {
    if (chain) {
      const x0 = article.x - 14;
      return chain.ids.flatMap((id) => {
        const p = chain.parent[id];
        const a = unitBox.get(id);
        const b = p ? unitBox.get(p) : undefined;
        const c = byId.get(id);
        const pu = p ? byId.get(p) : undefined;
        if (!p || !a || !b || !c || !pu) return [];
        const y1 = a.y + a.h / 2;
        const y2 = b.y + b.h / 2;
        const bend = 28 + Math.min(150, Math.abs(y1 - y2) * 0.12);
        const detail = edgeDetail(c, pu, { judgmentOf: app.judgmentOf, followUpOf: app.followUpOf, links: app.links, edited: (x) => app.edits.get(x)?.repliesTo !== undefined });
        return [{ key: `${id}>${p}`, d: `M ${x0} ${y1} C ${x0 - bend} ${y1}, ${x0 - bend} ${y2}, ${x0} ${y2}`, mid: { x: x0 - bend * 0.75, y: (y1 + y2) / 2 }, detail }];
      });
    }
    if (idea && selected?.kind === 'idea') {
      const box = ideaBox.get(selected.key);
      if (!box) return [];
      const ix = box.x;
      const iy = box.y + box.h / 2;
      const ax = article.x + article.w + 14;
      return idea.ids.flatMap((id) => {
        const b = unitBox.get(id);
        if (!b) return [];
        const uy = b.y + b.h / 2;
        return [{ key: `idea>${id}`, d: `M ${ix} ${iy} C ${ix - 70} ${iy}, ${ax + 70} ${uy}, ${ax} ${uy}`, mid: { x: (ix + ax) / 2, y: (iy + uy) / 2 }, unit: id }];
      });
    }
    return [];
  });

  // ---- 連線的說明（浮動卡片） ----
  let hover = $state<{ edge: Edge; x: number; y: number } | null>(null);
  const showAt = (edge: Edge, x: number, y: number) => (hover = { edge, x: Math.min(x + 18, window.innerWidth - 380), y: Math.min(y + 18, window.innerHeight - 260) });
  function focusEdge(edge: Edge, el: SVGPathElement) {
    const r = el.getBoundingClientRect();
    showAt(edge, r.left + r.width / 2, r.top + r.height / 2);
  }

  let marks = $derived(lit ? [...lit].flatMap((id) => unitBox.get(id) ?? []) : []);
  let bands = $derived.by(() => {
    const heads = paraBox.filter((p) => p.heading);
    return heads.map((p, i) => ({ y: p.rect.y, h: (heads[i + 1]?.rect.y ?? world.h) - p.rect.y, kind: p.heading!, label: app.L('section', p.heading!) }));
  });
  function jump(p: { x: number; y: number }) {
    canvas?.stop();
    view = { ...view, x: vp.w / 2 - p.x * view.k, y: vp.h / 2 - p.y * view.k };
  }
</script>

<div class="explore" id="explore">
  <header class="ex-bar">
    <a class="ex-back" href="/runs/{runId}?step=summary" id="explore-back">← 回到政見摘要</a>
    <h1 title={title}>{title || '探索'}</h1>
    <div class="ex-zoom" role="group" aria-label="縮放">
      <button type="button" class="btn small" id="zoom-out" aria-label="縮小" onclick={() => zoomBy(0.8)}>−</button>
      <span class="pct" id="zoom-pct">{Math.round(view.k * 100)}%</span>
      <button type="button" class="btn small" id="zoom-in" aria-label="放大" onclick={() => zoomBy(1.25)}>＋</button>
      <button type="button" class="btn small" id="fit-all" onclick={fitAll}>全部顯示</button>
    </div>
  </header>

  <div class="ex-main">
    <div class="ex-stage">
      <ExploreCanvas bind:this={canvas} bind:view bind:viewport {limits} onBackground={clear}>
        <div class="ex-layout" bind:this={layout}>
          <div class="ex-top">
            <Stats sentences={app.sentences} labels={app.viewLabels} eff={app.eff} links={app.links} cands={app.cands} who={app.who} L={app.L} sections={app.sections} />
            <Exchanges units={app.sentences} judgmentKeys={app.judgmentKeys} judgmentOf={app.judgmentOf} sections={app.sections} cands={app.cands} L={app.L} analyzed={app.hasExchanges} />
          </div>
          <div class="ex-body">
            <ExploreArticle {paras} who={app.who} L={app.L} {fnOf} {lit} {focusId} inChain={(id) => built.chainOf.has(id)} onUnit={clickUnit} />
            <ExploreConclusion summary={app.summary} who={app.who} selected={selected?.kind === 'idea' ? selected.key : null} onIdea={selectIdea} />
          </div>
          <svg class="ex-lines" width={world.w} height={world.h} aria-hidden={edges.length ? undefined : 'true'}>
            <defs>
              <marker id="ex-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" /></marker>
            </defs>
            {#each edges as e (e.key)}
              <path class="line" class:on={hover?.edge.key === e.key} class:idea={Boolean(e.unit)} d={e.d} marker-end="url(#ex-arrow)" />
              <path
                class="hit"
                data-edge={e.key}
                d={e.d}
                role="button"
                tabindex="0"
                aria-label={e.detail ? `${nameOf(byId.get(e.detail.child)!.speaker)} 回應 ${nameOf(byId.get(e.detail.parent)!.speaker)}` : '依據的發言'}
                onpointerenter={(ev) => showAt(e, ev.clientX, ev.clientY)}
                onpointermove={(ev) => showAt(e, ev.clientX, ev.clientY)}
                onpointerleave={() => (hover = null)}
                onfocus={(ev) => focusEdge(e, ev.currentTarget)}
                onblur={() => (hover = null)}
              />
            {/each}
          </svg>
        </div>
      </ExploreCanvas>

      {#if idea && selected?.kind === 'idea'}
        <div class="ex-ideabar" id="idea-bar">
          <span class="txt">{preview(idea.text, 24)}</span>
          {#if idea.ids.length}
            <span class="n">第 {ideaAt + 1} / {idea.ids.length} 句</span>
            <button type="button" class="btn small" id="idea-prev" disabled={ideaAt === 0} onclick={() => stepIdea(-1)}>上一句</button>
            <button type="button" class="btn small" id="idea-next" disabled={ideaAt >= idea.ids.length - 1} onclick={() => stepIdea(1)}>下一句</button>
          {:else}<span class="n">依據的發言不在逐字稿裡了</span>{/if}
          <button type="button" class="btn small" id="idea-cancel" aria-label="取消，回到結論" onclick={cancel}>✕</button>
        </div>
      {/if}

      <ChainPanel {rows} analyzed={app.hasExchanges} selectedId={chain?.id ?? null} units={chainUnits} {focusId} who={app.who} L={app.L} onSelect={selectChain} onUnit={chainUnit} bind:open={panelOpen} />

      <ExploreMinimap {world} {vp} {view} paras={paraBox.map((p) => ({ rect: p.rect, color: app.who(p.speaker).color }))} {bands} {marks} onJump={jump} />
    </div>
  </div>

  {#if hover}
    {@const e = hover.edge}
    <div class="edge-card" id="edge-card" role="tooltip" style="left:{hover.x}px; top:{hover.y}px">
      {#if e.detail}
        {@const d = e.detail}
        {@const p = byId.get(d.parent)!}
        {@const c = byId.get(d.child)!}
        <p class="ec-kind">
          <span class="chip">{d.defends ? '回應攻擊' : '回應'}</span>
          {#if d.answered}<span class="chip" data-answered={d.answered}>{nameOf(c.speaker)}：{app.L('answered', d.answered)}</span>{/if}
          {#if d.nonReply}<span class="chip">{app.L('nonReply', d.nonReply)}</span>{/if}
          {#if d.followUp}<span class="chip">追問：{app.L('followUp', d.followUp)}</span>{/if}
          {#if d.edited}<span class="chip muted">使用者改過</span>{/if}
        </p>
        <div class="ec-unit"><p class="ec-who">{nameOf(p.speaker)}・{fmtTime(p.start)}</p><p class="ec-text">{preview(p.display ?? p.text, 90)}</p></div>
        <p class="ec-arrow">↓ 回應</p>
        <div class="ec-unit"><p class="ec-who">{nameOf(c.speaker)}・{fmtTime(c.start)}</p><p class="ec-text">{preview(c.display ?? c.text, 90)}</p></div>
      {:else if e.unit}
        {@const u = byId.get(e.unit)!}
        <p class="ec-kind"><span class="chip">依據的發言</span></p>
        <div class="ec-unit"><p class="ec-who">{nameOf(u.speaker)}・{fmtTime(u.start)}</p><p class="ec-text">{preview(u.display ?? u.text, 120)}</p></div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .explore { position: fixed; inset: 0; display: flex; flex-direction: column; background: var(--paper); }
  .ex-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 20px; padding: 10px 20px; background: var(--surface); border-bottom: 1px solid var(--rule); }
  .ex-back { font-size: 15px; text-decoration: none; white-space: nowrap; }
  .ex-bar h1 { flex: 1 1 auto; min-width: 0; margin: 0; font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ex-zoom { display: flex; align-items: center; gap: 6px; }
  .ex-zoom .pct { min-width: 52px; text-align: center; font-size: 14px; font-variant-numeric: tabular-nums; color: var(--muted); }
  .ex-main { flex: 1 1 auto; min-height: 0; display: flex; }
  .ex-stage { position: relative; flex: 1 1 auto; min-width: 0; }
  .ex-layout { position: relative; padding: 80px; width: max-content; }
  .ex-top { margin-left: 200px; width: 1280px; margin-bottom: 96px; }
  .ex-body { display: flex; align-items: flex-start; gap: 120px; margin-left: 200px; }
  .ex-lines { position: absolute; top: 0; left: 0; pointer-events: none; overflow: visible; }
  .ex-lines marker path { fill: var(--accent); }
  .line { fill: none; stroke: var(--accent); stroke-width: 2.5; opacity: 0.75; }
  .line.idea { stroke-dasharray: 6 5; }
  .line.on { stroke-width: 4; opacity: 1; }
  .hit { fill: none; stroke: transparent; stroke-width: 18; pointer-events: stroke; cursor: help; outline: none; }
  .ex-ideabar { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 8px 10px 8px 18px; background: var(--surface); border: 1px solid var(--line); border-radius: 999px; box-shadow: var(--shadow); font-size: 14px; white-space: nowrap; }
  .ex-ideabar .n { color: var(--muted); }
  .edge-card { position: fixed; z-index: 30; width: 360px; padding: 14px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; box-shadow: var(--shadow); pointer-events: none; font-size: 14px; }
  .ec-kind { margin: 0 0 10px; display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 2px 10px; border-radius: 999px; background: var(--accent-tint); font-size: 12px; }
  .chip.muted { background: var(--line); color: var(--muted); }
  .chip[data-answered='reply'] { background: var(--acclaim-tint); }
  .chip[data-answered='none'] { background: var(--attack-tint); }
  .chip[data-answered='implicit'] { background: var(--defense-tint); }
  .ec-unit { padding: 8px 10px; border-radius: 12px; background: var(--paper); }
  .ec-who { margin: 0 0 2px; font-size: 12px; color: var(--muted); }
  .ec-text { margin: 0; line-height: 1.6; }
  .ec-arrow { margin: 6px 0; font-size: 12px; color: var(--muted); text-align: center; }
</style>
