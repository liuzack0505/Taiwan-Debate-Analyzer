<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { AnalysisView, UnitCard as UnitCardFields } from '../../shared/utils/analysis-view.ts';
  import { ExploreCamera } from '../states/explore-camera.svelte.ts';
  import { ExploreController } from '../states/explore-controller.svelte.ts';
  import type { Rect, Size } from '../../shared/utils/camera.ts';
  import { edgePath, paragraphs, placeCard } from '../utils/explore-layout.ts';
  import { preview } from '#lib/rule/text.ts';
  import { fmtTime } from '#lib/rule/segment.ts';
  import Composition from '../../shared/components/Composition.svelte';
  import Player from '../../shared/components/Player.svelte';
  import TrackGraph from '../../shared/components/TrackGraph.svelte';
  import AttackMode from './AttackMode.svelte';
  import ChainMode from './ChainMode.svelte';
  import ConclusionMode from './ConclusionMode.svelte';
  import ExploreArticle from './ExploreArticle.svelte';
  import ExploreCanvas from './ExploreCanvas.svelte';
  import ExploreMinimap from './ExploreMinimap.svelte';
  import ExplorePanel from './ExplorePanel.svelte';
  import Switcher from './Switcher.svelte';

  // 探索頁：全螢幕的畫布上只有整篇逐字稿（像文章）；左上角浮著面板，分成發言組成、討論點、攻擊、結論四個模式，右下是小地圖。
  // 手機（窄於 700 px）：面板是底部的抽屜、沒有小地圖、文章欄比較窄，上面一列的按鈕只有圖示；移到單位或鏈不會縮到看不清楚字
  // 討論點：畫布上有兩區，一次只看得到一區：逐字稿，和選了的討論點的圖（TrackGraph，和第 4 步一樣），圖在文章欄的右邊、
  // 和這個討論點的第一個單位一樣高。進這個模式就移到圖；一定有一個選了的討論點（第一次是第一個）。
  // 圖上每個方塊有一個按鈕移到逐字稿的那個單位；在逐字稿點一個在討論點裡的單位就回到圖上它的方塊。
  // 拖曳和縮放留在看得到的那一區裡，另一區藏起來。面板是全部討論點的清單（ChainMode）。
  // 攻擊：點矩陣的一格，一次看一句攻擊和它的回應（回應連到攻擊）。結論：點一項主張，標出它依據的單位。
  // 換模式就清掉前一個模式標出來的東西。資料都從 analysis 來（本機網站是 app.analysis，公開網站是資料包算的）：這一頁不知道資料從哪裡來。
  // 這一頁是唯讀的
  let {
    analysis,
    title,
    backHref,
    backLabel,
  }: { analysis: AnalysisView; title: string; backHref: string; backLabel: string } = $props();

  // ---- 選了什麼、怎麼換：都在控制器（web/explore/states/explore-controller.svelte.ts）；這一頁管畫布、量位置、卡片和小地圖 ----
  const ctl = new ExploreController(() => analysis, {
    move: (to) => ('unit' in to ? cam.moveToUnit(to.unit) : cam.follow(to.follow, to.always)),
    seek: (t) => Boolean(player?.seek(t)),
    pause: () => player?.pause(),
    unpick: () => graph?.unpick(),
    hideTip: () => hideTip(),
    hideEdge: () => (hover = null),
  });
  let byId = $derived(analysis.byId);
  let paras = $derived(paragraphs(analysis.units, analysis.sections));
  let rows = $derived(ctl.chains.map((c) => ({ id: c.id, title: c.title, size: c.ids.length })));
  let titleOf = $derived(new Map(ctl.chains.map((c) => [c.id, c.title])));
  const fnOf = (id: string) => analysis.eff(id);
  const nameOf = (id: string) => analysis.who(id).displayName;
  let chain = $derived(ctl.chain);
  let inGraph = $derived(ctl.inGraph);
  let lit = $derived(ctl.lit);
  let graph = $state<ReturnType<typeof TrackGraph> | null>(null);
  // 手動改了類別，這一格一句攻擊也沒有了：回到表格
  $effect(() => {
    void ctl.attackItems;
    untrack(() => ctl.dropEmptyCell());
  });

  // ---- 影片（面板的「影片」分頁）：在任何分頁連點兩下一句就從它開始播；播的時候標出正在播的單位，跟隨時畫布跟著它 ----
  let videoId = $derived(analysis.videoId);
  let player = $state<ReturnType<typeof Player> | null>(null);

  // ---- 畫布：視角和移動在相機（web/explore/states/explore-camera.svelte.ts）；這一頁量位置交給它 ----
  let canvas = $state<ReturnType<typeof ExploreCanvas> | null>(null);
  let viewport = $state<HTMLDivElement | null>(null);
  let layout = $state<HTMLDivElement | null>(null);
  const cam = new ExploreCamera(ctl, {
    animate: (to, ms) => canvas?.animateTo(to, ms),
    stop: () => canvas?.stop(),
    overlays: () => {
      const map = viewport?.parentElement?.querySelector<HTMLElement>('#ex-minimap');
      const sheet = viewport?.parentElement?.querySelector<HTMLElement>('#explore-panel');
      const sheetTop =
        sheet && viewport ? sheet.getBoundingClientRect().top - viewport.getBoundingClientRect().top : null;
      return { map: map?.offsetWidth ?? 0, sheetTop };
    },
  });
  let paraBox = $state<{ id: string; speaker: string; heading?: string; rect: Rect }[]>([]);
  let starting = false;
  let phone = $derived(cam.phone);
  const GRAPH_PAD = 24;

  // 量每個單位（第一行）、段落和文章欄在畫布上的位置；換版面寬度、字型載入或內容變了才需要再量
  function measure() {
    if (!layout) return;
    const base = layout.getBoundingClientRect();
    const k = cam.view.k;
    const toWorld = (r: DOMRect): Rect => ({
      x: (r.left - base.left) / k,
      y: (r.top - base.top) / k,
      w: r.width / k,
      h: r.height / k,
    });
    const units = new Map<string, Rect>();
    for (const el of layout.querySelectorAll<HTMLElement>('[data-unit]')) {
      const r = el.getClientRects()[0];
      if (r) units.set(el.dataset.unit!, toWorld(r));
    }
    paraBox = [...layout.querySelectorAll<HTMLElement>('[data-para]')].map((el) => {
      const p = paras.find((x) => x.id === el.dataset.para);
      return {
        id: el.dataset.para!,
        speaker: el.dataset.speaker!,
        heading: p?.heading,
        rect: toWorld(el.getBoundingClientRect()),
      };
    });
    const a = layout.querySelector('#ex-article');
    if (a) cam.article = toWorld(a.getBoundingClientRect());
    cam.units = units;
    cam.world = { w: layout.offsetWidth, h: layout.offsetHeight };
  }
  const measureViewport = () => {
    if (viewport) cam.vp = { w: viewport.clientWidth, h: viewport.clientHeight };
  };

  onMount(() => {
    const ro = new ResizeObserver(() => {
      measureViewport();
      measure();
    });
    if (viewport) ro.observe(viewport);
    if (layout) ro.observe(layout);
    void document.fonts?.ready.then(() => measure());
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ctl.cancel();
    };
    window.addEventListener('keydown', key);
    return () => {
      ro.disconnect();
      window.removeEventListener('keydown', key);
    };
  });
  // 內容變了（打開這一筆）就重新量；第一次量好之後，相機放好第一個視角
  $effect(() => {
    void paras;
    void tick().then(() => {
      measure();
      if (!cam.ready && !starting && viewport && cam.world.w > 1) {
        starting = true;
        measureViewport();
        // 等小地圖和手機的版面依視窗大小畫好，再放（文章欄不跑到小地圖下面）
        void tick().then(() => {
          measure();
          cam.start();
        });
      }
    });
  });

  // 鍵盤把焦點移到一個單位：相機決定要不要移。滑鼠點的單位本來就在眼前，畫布不動
  function focusIn(e: FocusEvent) {
    const el = e.target as HTMLElement;
    const id = el.dataset?.unit;
    if (id && el.matches(':focus-visible')) cam.focusUnit(id);
  }
  // 只在正在播的單位換了的時候跟過去（打開跟隨不算：那是按鈕自己移，或連點的那一句本來就在眼前）
  $effect(() => {
    const id = ctl.playingId;
    untrack(() => {
      if (id && ctl.follow) cam.follow(id);
    });
  });
  // 收起面板就暫停影片
  $effect(() => {
    if (!cam.panelOpen) untrack(() => player?.pause());
  });
  // 討論點的圖量好了才移過去（控制器的 pending）
  $effect(() => cam.showPendingGraph());
  // ---- 連線 ----
  // child 回應 parent
  type Edge = { key: string; d: string; mid: { x: number; y: number }; child: string; parent: string };
  // 要畫的連線（回應的單位 → 被回應的單位）：攻擊是每個回應到那一句攻擊；討論點（線在它的圖上）和主張不畫線
  let pairs = $derived.by<[string, string][]>(() => {
    const attack = ctl.attack;
    if (attack) return attack.replies.map((r) => [r.id, attack.attack.id] as [string, string]);
    return [];
  });
  let edges = $derived.by<Edge[]>(() => {
    const x0 = cam.article.x - 14;
    return pairs.flatMap(([id, p]) => {
      const a = cam.units.get(id);
      const b = cam.units.get(p);
      const c = byId.get(id);
      const pu = byId.get(p);
      if (!a || !b || !c || !pu) return [];
      // 手機上文章欄左邊的空白比較小：連線彎得少一點，才不會跑出畫面
      const { d, mid } = edgePath(x0, a.y + a.h / 2, b.y + b.h / 2, phone ? 44 : 178);
      return [{ key: `${id}>${p}`, d, mid, child: c.id, parent: pu.id }];
    });
  });

  // ---- 單位的說明（滑鼠停 1 秒的浮動卡片）：類別、主題和模型的信心，只有候選人的單位有 ----
  const CARD_DELAY = 500;
  type UnitCard = { id: string; left: number; top?: number; bottom?: number; card: UnitCardFields };
  let unitTip = $state<UnitCard | null>(null);
  let tipTimer: ReturnType<typeof setTimeout> | null = null;
  function hideTip() {
    if (tipTimer) clearTimeout(tipTimer);
    tipTimer = null;
    unitTip = null;
  }
  function hoverUnit(id: string, el: HTMLElement) {
    hideTip();
    if (!analysis.card(id)) return;
    tipTimer = setTimeout(() => {
      tipTimer = null;
      const card = analysis.card(id);
      const r = el.getClientRects()[0];
      if (!card || !r) return;
      // 放在這一句開頭的下面；下面放不下就放上面；不超出視窗，也不蓋到展開的面板
      const W = 300;
      const H = card.fn.changed || card.topic.changed || card.fn.jev || card.topic.jev ? 190 : 140;
      const panel = cam.panelOpen && !phone ? document.getElementById('explore-panel')?.getBoundingClientRect() : null;
      const minLeft = panel ? panel.right + 8 : 8;
      const left = Math.max(minLeft, Math.min(r.left, window.innerWidth - W - 8));
      unitTip =
        r.bottom + 8 + H <= window.innerHeight
          ? { id, left, top: r.bottom + 8, card }
          : { id, left, bottom: window.innerHeight - r.top + 8, card };
    }, CARD_DELAY);
  }
  function leaveUnit(id: string) {
    if (unitTip?.id === id || tipTimer) hideTip();
  }
  // 畫布動了（拖曳、滾輪、縮放、從面板移動、跟隨）就收起來，也不再等著打開
  $effect(() => {
    void cam.view;
    untrack(() => (tipTimer || unitTip) && hideTip());
  });
  onMount(() => () => (hideTip(), ctl.dispose()));
  const pct = (c: number) => `${Math.round(c * 100)}%`;

  // ---- 連線的說明（浮動卡片） ----
  // hover 是指標（或得到焦點的連線中間）的位置；卡片畫出來之後量它的大小，再放到不超出視窗、盡量不蓋到選了的單位的地方
  let hover = $state<{ edge: Edge; x: number; y: number } | null>(null);
  const showAt = (edge: Edge, x: number, y: number) => (hover = { edge, x, y });
  let edgeCard = $state<HTMLDivElement | null>(null);
  let cardAt = $state<{ left: number; top: number } | null>(null);
  $effect(() => {
    const h = hover;
    const el = edgeCard;
    if (!h || !el) {
      cardAt = null;
      return;
    }
    const r = el.getBoundingClientRect();
    const f = untrack(() => ctl.focusId);
    const fr = f ? document.querySelector(`[data-unit="${f}"]`)?.getClientRects()[0] : null;
    cardAt = placeCard(
      { x: h.x, y: h.y },
      { w: r.width, h: r.height },
      { w: window.innerWidth, h: window.innerHeight },
      { avoid: fr ? [{ x: fr.left, y: fr.top, w: fr.width, h: fr.height }] : [] },
    );
  });
  function focusEdge(edge: Edge, el: SVGPathElement) {
    const r = el.getBoundingClientRect();
    showAt(edge, r.left + r.width / 2, r.top + r.height / 2);
  }

  let marks = $derived(lit ? [...lit].flatMap((id) => cam.units.get(id) ?? []) : []);
  let bands = $derived.by(() => {
    const heads = paraBox.filter((p) => p.heading);
    return heads.map((p, i) => ({
      y: p.rect.y,
      h: (heads[i + 1]?.rect.y ?? cam.world.h) - p.rect.y,
      kind: p.heading!,
      label: analysis.L('section', p.heading!),
    }));
  });
  // 小地圖畫看得到的那一區：圖這一區是每個方塊（講者的顏色），四邊留一點空白
  let mapAt = $derived(inGraph ? { x: cam.graphAt.x - GRAPH_PAD, y: cam.graphAt.y - GRAPH_PAD } : { x: 0, y: 0 });
  let mapWorld = $derived<Size>(
    inGraph ? { w: cam.graph.size.w + 2 * GRAPH_PAD, h: cam.graph.size.h + 2 * GRAPH_PAD } : cam.world,
  );
  const inMap = (r: Rect): Rect => ({ ...r, x: r.x - mapAt.x, y: r.y - mapAt.y });
  let mapParas = $derived(
    inGraph
      ? [...cam.graph.boxes].flatMap(([id, b]) =>
          byId.get(id)
            ? [
                {
                  rect: { x: b.x + GRAPH_PAD, y: b.y + GRAPH_PAD, w: b.w, h: b.h },
                  color: analysis.who(byId.get(id)!.speaker).color,
                },
              ]
            : [],
        )
      : paraBox.map((p) => ({ rect: p.rect, color: analysis.who(p.speaker).color })),
  );
  let mapPlaying = $derived.by(() => {
    const playingId = ctl.playingId;
    if (!playingId) return null;
    if (!inGraph) return cam.units.get(playingId) ?? null;
    const b = cam.boxOf(playingId);
    return b ? inMap(b) : null;
  });
</script>

<!-- 只有這一頁把畫面延伸到手機的安全區域外：抽屜和上面一列自己留安全區域的空白 -->
<svelte:head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /></svelte:head>

{#snippet videoPart()}
  <div class="ex-video" id="explore-video">
    <Player bind:this={player} {videoId} onTime={(t) => ctl.onTime(t)} onUnavailable={() => ctl.unavailable()} />
    {#if ctl.noSync}
      <p class="ex-vnote" id="video-no-sync">影片無法跟著文字同步。</p>
    {:else}
      <div class="ex-vbar">
        <button type="button" class="btn small" id="follow" aria-pressed={ctl.follow} onclick={() => ctl.toggleFollow()}>{ctl.follow ? '跟隨中' : '跟隨'}</button>
        <span class="ex-vhint" id="video-hint">連點兩下句子開始播放影片</span>
      </div>
    {/if}
  </div>
{/snippet}

<div class="explore" id="explore" data-section={inGraph ? 'graph' : 'article'}>
  <header class="ex-bar">
    <a class="ex-back" href={backHref} id="explore-back"><span aria-hidden="true">←</span><span class="lbl">{backLabel}</span></a>
    <h1 title={title}>{title || '探索'}</h1>
    <div class="ex-zoom" role="group" aria-label="縮放">
      <button type="button" class="zb" id="zoom-out" aria-label="縮小" onclick={() => cam.zoomBy(0.8)}>−</button>
      <span class="pct" id="zoom-pct">{Math.round(cam.view.k * 100)}%</span>
      <button type="button" class="zb" id="zoom-in" aria-label="放大" onclick={() => cam.zoomBy(1.25)}>＋</button>
      <button type="button" class="zb fit" id="fit-all" aria-label="全部顯示" onclick={() => cam.fitAll()}
        ><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg><span class="lbl">全部顯示</span></button
      >
    </div>
  </header>

  <div class="ex-main">
    <div class="ex-stage">
      <ExploreCanvas bind:this={canvas} bind:view={cam.view} bind:viewport limits={cam.limits} bound={(v) => cam.bound(v)} onBackground={() => ctl.cancel()} onUserMove={() => ctl.userMoved()}>
        <div class="ex-layout" bind:this={layout} onfocusin={focusIn}>
          <div class="ex-sec" id="ex-transcript" class:off={inGraph} inert={inGraph}>
          <ExploreArticle {paras} who={analysis.who} L={analysis.L} {fnOf} {lit} focusId={ctl.focusId} playingId={ctl.playingId} inChain={(id) => ctl.mode === 'chains' && ctl.pointsOf.has(id)} onUnit={(id) => ctl.clickUnit(id)} onPlay={(id) => ctl.play(id)} onHover={hoverUnit} onLeave={leaveUnit} />
          <svg class="ex-lines" width={cam.world.w} height={cam.world.h} aria-hidden={edges.length ? undefined : 'true'}>
            <defs>
              <marker id="ex-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" /></marker>
            </defs>
            {#each edges as e (e.key)}
              <path class="line" class:on={hover?.edge.key === e.key} d={e.d} marker-end="url(#ex-arrow)" />
              <path
                class="hit"
                data-edge={e.key}
                d={e.d}
                role="button"
                tabindex="0"
                aria-label="{nameOf(byId.get(e.child)!.speaker)} 回應 {nameOf(byId.get(e.parent)!.speaker)}"
                onpointerenter={(ev) => showAt(e, ev.clientX, ev.clientY)}
                onpointermove={(ev) => showAt(e, ev.clientX, ev.clientY)}
                onpointerleave={() => (hover = null)}
                onfocus={(ev) => focusEdge(e, ev.currentTarget)}
                onblur={() => (hover = null)}
              />
            {/each}
          </svg>
          </div>
          {#if chain}
            {@const c = chain}
            <div class="ex-sec ex-graph" id="ex-graph" data-point={c.id} class:off={!inGraph} inert={!inGraph} style="left:{cam.graphAt.x}px; top:{cam.graphAt.y}px">
              {#key c.id}
                <TrackGraph
                  bind:this={graph}
                  chain={c}
                  {byId}
                  who={analysis.who}
                  fixed
                  focus={ctl.graphFocus}
                  playing={ctl.playingId}
                  onSeek={videoId && !ctl.noSync ? (t) => ctl.playAt(t) : undefined}
                  onReplied={(list) => (ctl.replied = list)}
                  refTitle={(id) => titleOf.get(id) ?? ''}
                  onJump={(point, unit) => ctl.showPoint(point, unit)}
                  onLocate={(id) => ctl.locate(id)}
                  onLayout={(boxes, size) => (cam.graph = { for: c.id, boxes, size })}
                />
              {/key}
            </div>
          {/if}
        </div>
      </ExploreCanvas>

      <ExplorePanel mode={ctl.mode} onMode={(m) => ctl.setMode(m)} bind:open={cam.panelOpen} video={videoId ? videoPart : undefined}>
        {#snippet children(open)}
          {#if ctl.mode === 'composition'}
            <Switcher id="section" prevLabel="上一種段落" nextLabel="下一種段落" onPrev={analysis.sections?.length ? () => ctl.turnSection(-1) : undefined} onNext={analysis.sections?.length ? () => ctl.turnSection(1) : undefined}>
              {#if analysis.sections?.length}<span class="count">段落</span> <span class="sw-sub" id="section-name" data-section={ctl.only}>{ctl.only === 'all' ? '全部' : analysis.L('section', ctl.only)}</span>{:else}發言組成{/if}
            </Switcher>
            {#if open}
              <div class="ep-body ep-comp" id="composition-body">
                <Composition {analysis} filter={false} bind:only={ctl.only} />
              </div>
            {/if}
          {:else if ctl.mode === 'chains'}
            <ChainMode {rows} analyzed={analysis.points !== null} selectedId={chain?.id ?? null} replied={ctl.replied} {byId} who={analysis.who} onSelect={(id) => ctl.showPoint(id)} {open} />
          {:else if ctl.mode === 'attacks'}
            <AttackMode {analysis} cell={ctl.cell} items={ctl.attackItems} index={ctl.attackIdx} focusId={ctl.focusId} {open}
              onCell={(a, t) => ctl.selectCell(a, t)} onIndex={(i) => ctl.showAttack(i)} onBack={() => ctl.cancel()} onUnit={(id) => ctl.showUnit(id)} onPlay={(id) => ctl.play(id)} />
          {:else if ctl.mode === 'conclusion'}
            <ConclusionMode summary={analysis.summary} who={analysis.who} cand={ctl.conclusion.cand} dir={ctl.conclusion.dir} selected={ctl.selected?.kind === 'idea' ? ctl.selected.key : null} idea={ctl.idea} at={ctl.ideaAt} units={ctl.ideaUnits} focusId={ctl.focusId} {open}
              onCand={(by) => ctl.turnCand(by)} onDir={(by) => ctl.turnDir(by)} onIdea={(key) => ctl.selectIdea(key)} onStep={(by) => ctl.stepIdea(by)} onUnit={(id) => ctl.showUnit(id)} onPlay={(id) => ctl.play(id)} onCancel={() => ctl.cancel()} />
          {/if}
        {/snippet}
      </ExplorePanel>

      {#if !phone}<ExploreMinimap world={mapWorld} vp={cam.vp} view={{ k: cam.view.k, x: cam.view.x + mapAt.x * cam.view.k, y: cam.view.y + mapAt.y * cam.view.k }} paras={mapParas} bands={inGraph ? [] : bands} marks={inGraph ? [] : marks} playing={mapPlaying} onJump={(p) => cam.jump({ x: p.x + mapAt.x, y: p.y + mapAt.y })} />{/if}
    </div>
  </div>

  {#if unitTip}
    {@const t = unitTip}
    {@const u = byId.get(t.id)}
    <div class="unit-card" id="unit-card" data-unit-card={t.id} role="tooltip" style="left:{t.left}px; {t.top !== undefined ? `top:${t.top}px` : `bottom:${t.bottom}px`}">
      {#if u}<p class="uc-who">{nameOf(u.speaker)}・{fmtTime(u.start)}</p>{/if}
      {#each [['類別', 'function', t.card.fn], ['主題', 'topic', t.card.topic]] as const as [label, kind, f] (kind)}
        <div class="uc-row" data-field={kind}>
          <span class="uc-k">{label}</span>
          <span class="uc-v" data-value={f.value}>{analysis.L(kind, f.value)}</span>
          {#if f.conf !== undefined || f.rechecked}<span class="uc-conf">{[f.conf !== undefined ? `信心 ${pct(f.conf)}` : '', f.rechecked ? 'Haiku已複查' : ''].filter(Boolean).join('・')}</span>{/if}
        </div>
        {#if f.jev !== undefined}<p class="uc-model" data-jev={kind}>Haiku 重選，Jev：{analysis.L(kind, f.jev)}{f.conf !== undefined ? ` ${pct(f.conf)}` : ''}</p>{/if}
        {#if f.changed}<p class="uc-model" data-model={kind}>使用者改過，模型：{analysis.L(kind, f.model)}{f.conf !== undefined ? ` ${pct(f.conf)}` : ''}</p>{/if}
      {/each}
      {#if videoId && !ctl.noSync}<p class="uc-hint" id="unit-card-hint">連點兩下從這句開始放影片</p>{/if}
    </div>
  {/if}

  {#if hover}
    {@const e = hover.edge}
    <div class="edge-card" id="edge-card" role="tooltip" bind:this={edgeCard} style="left:{cardAt?.left ?? 0}px; top:{cardAt?.top ?? 0}px; visibility:{cardAt ? 'visible' : 'hidden'}">
      {#each [{ p: byId.get(e.parent)!, c: byId.get(e.child)! }] as { p, c } (e.key)}
        <div class="ec-unit"><p class="ec-who">{nameOf(p.speaker)}・{fmtTime(p.start)}</p><p class="ec-text">{preview(p.text, 90)}</p></div>
        <p class="ec-arrow">↓ 回應</p>
        <div class="ec-unit"><p class="ec-who">{nameOf(c.speaker)}・{fmtTime(c.start)}</p><p class="ec-text">{preview(c.text, 90)}</p></div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .explore { position: fixed; inset: 0; display: flex; flex-direction: column; padding: 0 env(safe-area-inset-right, 0px) 0 env(safe-area-inset-left, 0px); background: var(--paper); }
  .ex-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 20px; padding: 10px 20px; padding-top: max(10px, env(safe-area-inset-top, 0px)); background: var(--surface); border-bottom: 1px solid var(--rule); }
  .ex-back { flex: 0 0 auto; font-size: 15px; text-decoration: none; white-space: nowrap; }
  .ex-back .lbl { margin-left: 4px; }
  .ex-bar h1 { flex: 1 1 auto; min-width: 0; margin: 0; font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* 縮放的按鈕：不換行、不被擠小；手機上只有圖示（名稱還在 aria-label） */
  .ex-zoom { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .ex-zoom .pct { min-width: 52px; text-align: center; font-size: 14px; font-variant-numeric: tabular-nums; color: var(--muted); }
  .zb { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 40px; height: 40px; padding: 0 12px; border: 0; border-radius: 999px; background: var(--line); color: var(--ink); font-size: 15px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; }
  .zb:hover { filter: brightness(0.97); }
  .zb.fit { padding: 0 16px 0 14px; font-size: 14px; }
  @media (max-width: 699px) {
    .ex-bar { gap: 8px; padding: 6px 10px; padding-top: max(6px, env(safe-area-inset-top, 0px)); }
    .ex-back { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; margin-left: -4px; border-radius: 50%; font-size: 18px; }
    .ex-bar h1 { font-size: 15px; }
    .ex-zoom { gap: 2px; }
    .ex-zoom .pct { min-width: 40px; font-size: 13px; }
    .zb, .zb.fit { min-width: 36px; width: 36px; height: 36px; padding: 0; }
    .ex-back .lbl, .zb .lbl { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  }
  .ex-main { flex: 1 1 auto; min-height: 0; display: flex; }
  .ex-stage { position: relative; flex: 1 1 auto; min-width: 0; }
  .ex-layout { position: relative; padding: 80px; width: max-content; }
  /* 畫布上的兩區（逐字稿、討論點的圖）：一次只看得到一區，另一區淡出之後藏起來（也點不到、聚焦不到：inert） */
  .ex-sec { transition: opacity 0.25s; }
  .ex-sec.off { opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 0.25s, visibility 0s 0.25s; }
  .ex-graph { position: absolute; cursor: default; }
  @media (max-width: 699px) { .ex-layout { padding: 48px; } }
  .ep-comp :global(.section-filter) { margin: 12px 2px 0; }
  .ep-comp :global(.comp) { grid-template-columns: 1fr; gap: 10px; margin-top: 12px; }
  .ep-comp :global(.comp-card) { padding: 14px 16px; gap: 10px; box-shadow: none; background: color-mix(in srgb, var(--surface) 85%, transparent); }
  .ex-video { border-radius: 14px; overflow: hidden; background: var(--surface); }
  .ex-video :global(#player) { border-radius: 12px; overflow: hidden; background: #000; }
  .ex-vbar { display: flex; align-items: center; gap: 10px; padding: 10px 2px 0; }
  .ex-vbar .btn[aria-pressed='true'] { background: var(--accent); color: #fff; }
  .ex-vnote { margin: 8px 2px 0; font-size: 13px; color: var(--muted); }
  .ex-vhint { font-size: var(--fs-xs); color: var(--muted); }
  .ex-lines { position: absolute; top: 0; left: 0; pointer-events: none; overflow: visible; }
  .ex-lines marker path { fill: var(--accent); }
  .line { fill: none; stroke: var(--accent); stroke-width: 2.5; opacity: 0.75; }
  .line.on { stroke-width: 4; opacity: 1; }
  .hit { fill: none; stroke: transparent; stroke-width: 18; pointer-events: stroke; cursor: help; outline: none; }
  .unit-card { position: fixed; z-index: 30; width: 300px; padding: 12px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow); pointer-events: none; font-size: 14px; }
  .uc-who { margin: 0 0 8px; font-size: 12px; color: var(--muted); }
  .uc-row { display: flex; align-items: baseline; gap: 10px; padding: 3px 0; }
  .uc-k { width: 32px; flex: 0 0 auto; font-size: 12px; color: var(--muted); }
  .uc-v { flex: 1 1 auto; font-weight: 600; }
  .uc-conf { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .uc-model { margin: 0 0 4px 42px; font-size: 12px; color: var(--muted); }
  .uc-hint { margin: 8px 0 0; padding-top: 8px; border-top: 1px solid var(--line); font-size: var(--fs-xs); color: var(--muted); }
  .edge-card { position: fixed; z-index: 30; width: min(360px, calc(100vw - 16px)); max-height: calc(100vh - 16px); overflow: hidden; padding: 14px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; box-shadow: var(--shadow); pointer-events: none; font-size: 14px; }
  .ec-unit { padding: 8px 10px; border-radius: 12px; background: var(--paper); }
  .ec-who { margin: 0 0 2px; font-size: 12px; color: var(--muted); }
  .ec-text { margin: 0; line-height: 1.6; }
  .ec-arrow { margin: 6px 0; font-size: 12px; color: var(--muted); text-align: center; }
</style>
