<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { ExploreSource } from '../../client/explore-source.ts';
  import { attackPairs } from '../../shared/attacks.ts';
  import { SECTION_KINDS, type SectionKind } from '../../shared/exchanges.ts';
  import { centerColumn, clampView, edgePath, firstView, fitView, graphView, isPhone, paragraphs, placeCard, preview, READABLE_K, unitAt, zoomAt, type GraphBox, type Rect, type Size, type Space, type View } from '../../shared/explore.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import Composition from '../Composition.svelte';
  import Player from '../Player.svelte';
  import TrackGraph from '../TrackGraph.svelte';
  import AttackMode from './AttackMode.svelte';
  import ChainMode from './ChainMode.svelte';
  import ConclusionMode from './ConclusionMode.svelte';
  import ExploreArticle from './ExploreArticle.svelte';
  import ExploreCanvas from './ExploreCanvas.svelte';
  import ExploreMinimap from './ExploreMinimap.svelte';
  import ExplorePanel, { type Mode } from './ExplorePanel.svelte';
  import Switcher from './Switcher.svelte';

  // 探索頁：全螢幕的畫布上只有整篇逐字稿（像文章）；左上角浮著面板，分成發言組成、討論點、攻擊、結論四個模式，右下是小地圖。
  // 手機（窄於 700 px）：面板是底部的抽屜、沒有小地圖、文章欄比較窄，上面一列的按鈕只有圖示；移到單位或鏈不會縮到看不清楚字
  // 討論點：畫布上有兩區，一次只看得到一區：逐字稿，和選了的討論點的圖（TrackGraph，和第 4 步一樣），圖在文章欄的右邊、
  // 和這個討論點的第一個單位一樣高。進這個模式就移到圖；一定有一個選了的討論點（第一次是第一個）。
  // 圖上每個方塊有一個按鈕移到逐字稿的那個單位；在逐字稿點一個在討論點裡的單位就回到圖上它的方塊。
  // 拖曳和縮放留在看得到的那一區裡，另一區藏起來。面板是全部討論點的清單（ChainMode）。
  // 攻擊：點矩陣的一格，一次看一句攻擊和它的回應（回應連到攻擊）。結論：點一項主張，標出它依據的單位。
  // 換模式就清掉前一個模式標出來的東西。資料都從 source 來（本機網站是 app，公開網站是資料包）：這一頁不知道資料從哪裡來。
  // 這一頁是唯讀的
  let { source: app, title, backHref, backLabel }: { source: ExploreSource; title: string; backHref: string; backLabel: string } = $props();

  // ---- 資料 ----
  let byId = $derived(new Map(app.sentences.map((s) => [s.id, s])));
  let paras = $derived(paragraphs(app.sentences, app.sections));
  let chains = $derived(app.points ?? []);
  // 單位 → 有它的討論點（依時間）
  let chainsOf = $derived.by(() => {
    const out = new Map<string, string[]>();
    for (const c of chains) for (const id of c.ids) out.set(id, [...(out.get(id) ?? []), c.id]);
    return out;
  });
  let rows = $derived(chains.map((c) => ({ id: c.id, title: c.title, size: c.ids.length })));
  let titleOf = $derived(new Map(chains.map((c) => [c.id, c.title])));
  const fnOf = (id: string) => app.eff(id);
  const nameOf = (id: string) => {
    const w = app.who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };

  // ---- 模式、選了什麼 ----
  let mode = $state<Mode>('composition');
  type Sel = { kind: 'idea'; key: string } | { kind: 'attack'; a: string; t: string } | null;
  let selected = $state<Sel>(null);
  let attackAt = $state(0);
  let focusId = $state<string | null>(null);
  let ideaAt = $state(0);
  // 發言組成看哪一種段落：‹ › 是一個圈（全部 → 申論 → 提問 → 交叉詰問 → 全部）
  let only = $state<SectionKind | 'all'>('all');
  const SECTION_LOOP: (SectionKind | 'all')[] = ['all', ...SECTION_KINDS];
  function turnSection(by: number) {
    const n = SECTION_LOOP.length;
    only = SECTION_LOOP[(((SECTION_LOOP.indexOf(only) + by) % n) + n) % n];
  }
  // 選了的討論點：不在 selected 裡（Esc 不會取消它），離開討論點模式再回來還是它；第一次是第一個
  let pointId = $state('');
  let chain = $derived(mode === 'chains' ? (chains.find((c) => c.id === pointId) ?? chains[0] ?? null) : null);
  // 畫布上看得到的那一區：逐字稿，或選了的討論點的圖
  let section = $state<'article' | 'graph'>('article');
  let inGraph = $derived(section === 'graph' && !!chain);
  // 圖上標出來的方塊（從逐字稿或「回頭提」過來的）
  let graphFocus = $state<string | null>(null);
  // 圖上選了的方塊（或線）回應的單位：面板把清單換成「回應的是」
  let replied = $state<{ id: string; spans: [number, number][] }[]>([]);
  let graph = $state<ReturnType<typeof TrackGraph> | null>(null);
  function ideaOf(key: string) {
    const [cid, di, ii] = key.split('|');
    const idea = app.summary?.candidates.find((c) => c.id === cid)?.directions[Number(di)]?.ideas[Number(ii)];
    return idea ? { text: idea.text, ids: idea.sentenceIds.filter((id) => byId.has(id)) } : null;
  }
  let idea = $derived(selected?.kind === 'idea' ? ideaOf(selected.key) : null);
  let ideaUnits = $derived(idea ? idea.ids.flatMap((id) => byId.get(id) ?? []) : []);
  let cell = $derived(selected?.kind === 'attack' ? { a: selected.a, t: selected.t } : null);
  let attackItems = $derived(cell ? attackPairs({ sentences: app.sentences, labels: app.viewLabels, eff: app.eff, repliesTo: app.exchanges.repliesTo, attacker: cell.a, target: cell.t }) : []);
  let attackIdx = $derived(Math.min(attackAt, Math.max(0, attackItems.length - 1)));
  let attack = $derived(cell ? (attackItems[attackIdx] ?? null) : null);
  // 手動改了類別，這一格一句攻擊也沒有了：回到表格
  $effect(() => {
    if (cell && !attackItems.length) clear();
  });
  let lit = $derived<ReadonlySet<string> | null>(
    chain ? new Set(chain.ids) : idea ? new Set(idea.ids) : attack ? new Set([attack.attack.id, ...attack.replies.map((r) => r.id)]) : null,
  );

  // ---- 影片（面板的「影片」分頁）：在任何分頁連點兩下一句就從它開始播；播的時候標出正在播的單位，跟隨時畫布跟著它 ----
  let videoId = $derived(app.videoId);
  let player = $state<ReturnType<typeof Player> | null>(null);
  let playTime = $state(0);
  let started = $state(false); // 播過或點過單位之後才標出正在播的單位
  let noSync = $state(false); // 播放器載不進來：只有一般嵌入，不會同步
  let follow = $state(true);
  let playingId = $derived(started ? (unitAt(app.sentences, playTime)?.id ?? null) : null);
  function onTime(t: number) {
    playTime = t;
    if (t > 0) started = true;
  }
  // 從這個單位開始播，並且重新跟隨。觸控螢幕的連點兩下和瀏覽器的 dblclick 可能都送來：剛剛才從同一句開始播就不理
  let lastPlay = { id: '', t: 0 };
  function play(id: string) {
    const u = byId.get(id);
    cancelClick();
    const now = performance.now();
    if (lastPlay.id === id && now - lastPlay.t < 600) return;
    if (!u || !videoId || noSync || !player?.seek(u.start)) return;
    lastPlay = { id, t: now };
    playTime = u.start;
    started = true;
    follow = true;
  }
  // 圖上方塊的時間：從那裡播（圖這一區不跟隨）
  function playAt(t: number) {
    if (!player?.seek(t)) return;
    playTime = t;
    started = true;
  }

  // ---- 畫布：視角、量好的位置 ----
  let view = $state<View>({ x: 0, y: 0, k: 1 });
  let canvas = $state<ReturnType<typeof ExploreCanvas> | null>(null);
  let viewport = $state<HTMLDivElement | null>(null);
  let layout = $state<HTMLDivElement | null>(null);
  let vp = $state<Size>({ w: 1, h: 1 });
  let world = $state<Size>({ w: 1, h: 1 });
  let unitBox = $state(new Map<string, Rect>());
  let paraBox = $state<{ id: string; speaker: string; heading?: string; rect: Rect }[]>([]);
  let article = $state<Rect>({ x: 0, y: 0, w: 720, h: 1 });
  let ready = $state(false);
  let starting = false;
  let panelOpen = $state(true);
  let phone = $derived(isPhone(vp.w));
  // 面板展開時蓋住畫布左邊：移到某個單位時，文章欄放在面板右邊和小地圖左邊的中間（手機的面板在下面）
  let leftCover = $derived(panelOpen && !phone && vp.w > 1000 ? 432 : 0);
  // 畫布上沒被蓋住的地方：左邊扣掉展開的面板，右邊扣掉小地圖，手機的下面扣掉抽屜（量現在的位置）
  function freeSpace(): Space {
    const map = viewport?.parentElement?.querySelector<HTMLElement>('#ex-minimap');
    const right = phone ? vp.w : vp.w - (map?.offsetWidth ? map.offsetWidth + 32 : 16);
    let bottom = vp.h;
    const sheet = phone ? viewport?.parentElement?.querySelector<HTMLElement>('#explore-panel') : null;
    if (sheet && viewport) bottom = Math.max(vp.h * 0.3, sheet.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 8);
    return { left: leftCover, right, top: 0, bottom };
  }

  // ---- 討論點的圖這一區：在文章欄的右邊，和這個討論點的第一個單位一樣高 ----
  const GRAPH_GAP = 320;
  const GRAPH_PAD = 24;
  let gBoxes = $state<ReadonlyMap<string, GraphBox>>(new Map());
  let gSize = $state<Size>({ w: 1, h: 1 });
  // 量好的是哪一個討論點的圖
  let gFor = $state('');
  let gAt = $derived.by(() => {
    const first = chain?.ids.flatMap((id) => unitBox.get(id) ?? [])[0];
    return { x: article.x + article.w + GRAPH_GAP, y: first?.y ?? 0 };
  });
  const boxOf = (id: string): Rect | null => {
    const b = gBoxes.get(id);
    return b ? { x: gAt.x + b.x, y: gAt.y + b.y, w: b.w, h: b.h } : null;
  };
  let graphRect = $derived<Rect>({ x: gAt.x, y: gAt.y, w: gSize.w, h: gSize.h });
  // 看得到的那一區的範圍：拖曳、縮放和「全部顯示」都在它裡面
  let sectionRect = $derived<Rect>(inGraph ? graphRect : { x: 0, y: 0, w: world.w, h: world.h });
  const bound = (v: View) => (ready ? clampView(v, sectionRect, freeSpace()) : v);

  let fitK = $derived(fitView(sectionRect, vp, { max: 1 }).k);
  let limits = $derived({ min: Math.min(0.5, fitK * 0.9), max: 2.5 });

  // 量每個單位（第一行）、段落和文章欄在畫布上的位置；換版面寬度、字型載入或內容變了才需要再量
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
    paraBox = [...layout.querySelectorAll<HTMLElement>('[data-para]')].map((el) => {
      const p = paras.find((x) => x.id === el.dataset.para);
      return { id: el.dataset.para!, speaker: el.dataset.speaker!, heading: p?.heading, rect: toWorld(el.getBoundingClientRect()) };
    });
    const a = layout.querySelector('#ex-article');
    if (a) article = toWorld(a.getBoundingClientRect());
    unitBox = units;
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
  // 內容變了（打開這一筆）就重新量；第一次量好之後，把文章的寬度放進面板右邊的空間、從最上面開始
  $effect(() => {
    void paras;
    void tick().then(() => {
      measure();
      if (!ready && !starting && viewport && world.w > 1) {
        starting = true;
        vp = { w: viewport.clientWidth, h: viewport.clientHeight };
        // 等小地圖和手機的版面依視窗大小畫好，再把文章欄放進面板和小地圖中間（不跑到小地圖下面），不超過 100%
        void tick().then(() => {
          measure();
          view = firstView({ x: article.x, w: article.w }, freeSpace(), { pad: phone ? 16 : 24 });
          ready = true;
        });
      }
    });
  });

  // ---- 移動 ----
  // 文章欄兩邊留的空白：左邊要放得下回應的連線（畫在欄的左邊），兩邊一樣寬，欄才會在正中間。手機的連線彎得比較小，留得也少
  let columnPad = $derived(phone ? 40 : 72);
  // 移到一個單位：文章欄放在面板右邊和小地圖左邊的正中間，縮放到欄寬剛好放進去（但不小於看得清楚的縮放），這個單位在空白的高度中間
  function columnAt(id: string): View | null {
    const b = unitBox.get(id);
    if (!b) return null;
    return centerColumn({ x: article.x, w: article.w }, b.y + b.h / 2, freeSpace(), limits, { pad: columnPad, minK: READABLE_K });
  }
  function goToUnit(id: string) {
    follow = false;
    const v = columnAt(id);
    if (v) canvas?.animateTo(v);
  }
  // 全部顯示：整篇文章放進沒被蓋住的空間（面板右邊、小地圖左邊、手機的抽屜上面）
  function fitAll() {
    follow = false;
    const s = freeSpace();
    const v = fitView(sectionRect, { w: s.right - s.left, h: s.bottom - s.top }, { max: 1 });
    canvas?.animateTo({ ...v, x: v.x + s.left, y: v.y + s.top });
  }
  const zoomBy = (f: number) => {
    follow = false;
    canvas?.animateTo(zoomAt(view, { x: vp.w / 2, y: vp.h / 2 }, f, limits), 180);
  };
  // 跟隨：正在播的單位不在面板右邊看得到的地方，就移過去（和從面板移動一樣：文章欄在面板和小地圖中間）
  function inView(r: Rect) {
    const s = freeSpace();
    const top = r.y * view.k + view.y;
    const bottom = (r.y + r.h) * view.k + view.y;
    const left = r.x * view.k + view.x;
    return top >= s.top + 40 && bottom <= s.bottom - 40 && left >= s.left && left < s.right;
  }
  function followTo(id: string, always = false) {
    const b = unitBox.get(id);
    const v = columnAt(id);
    if (!b || !v || inGraph || (!always && inView(b))) return;
    canvas?.animateTo(v);
  }
  // 鍵盤把焦點移到一個單位：不在沒被蓋住的地方（例如在手機的抽屜下面）就把它移到那裡的高度中間，縮放不變。
  // 滑鼠點的單位本來就在眼前，畫布不動
  function focusIn(e: FocusEvent) {
    const el = e.target as HTMLElement;
    const id = el.dataset?.unit;
    if (!id || !el.matches(':focus-visible')) return;
    const b = unitBox.get(id);
    if (!b || inView(b)) return;
    follow = false;
    const s = freeSpace();
    const left = b.x * view.k + view.x;
    if (left < s.left || left >= s.right) return goToUnit(id);
    canvas?.animateTo({ ...view, y: (s.top + s.bottom) / 2 - (b.y + b.h / 2) * view.k });
  }
  // 只在正在播的單位換了的時候跟過去（打開跟隨不算：那是按鈕自己移，或連點的那一句本來就在眼前）
  $effect(() => {
    const id = playingId;
    untrack(() => {
      if (id && follow && ready) followTo(id);
    });
  });
  function toggleFollow() {
    follow = !follow;
    if (follow && playingId) followTo(playingId, true);
  }
  // 收起面板就暫停影片
  $effect(() => {
    if (!panelOpen) untrack(() => player?.pause());
  });

  // ---- 選擇 ----
  // 換模式：清掉前一個模式選的東西，畫布不動；進討論點就移到選了的討論點的圖，從圖離開就回到逐字稿上它的第一個單位
  // （已經在逐字稿這一區就不動）
  function setMode(m: Mode) {
    hideTip();
    const left = inGraph ? chain : null;
    clear();
    mode = m;
    if (m === 'chains') {
      const id = chains.find((c) => c.id === pointId)?.id ?? chains[0]?.id;
      if (id) showPoint(id);
    } else {
      section = 'article';
      const first = left?.ids.find((id) => unitBox.has(id));
      if (first) goToUnit(first);
    }
  }
  // 取消（Esc、取消按鈕）：只取消選擇（主張回到清單、攻擊回到表格；討論點留著，只清掉標出來的單位），畫布停在原地
  function cancel() {
    clear();
  }
  function clear() {
    cancelClick();
    graph?.unpick();
    selected = null;
    focusId = null;
    graphFocus = null;
    hover = null;
  }
  // 看一個討論點的圖：unit 是要標出來、放在中間的方塊（沒有就從圖的最上面開始）。圖量好了才移（pending）
  let pending = $state<{ unit: string | null } | null>(null);
  function showPoint(id: string, unit: string | null = null) {
    cancelClick();
    hideTip();
    pointId = id;
    section = 'graph';
    graphFocus = unit;
    focusId = null;
    hover = null;
    pending = { unit };
  }
  $effect(() => {
    const p = pending;
    if (!p || !chain || gFor !== chain.id || !ready || !gBoxes.size) return;
    untrack(() => {
      pending = null;
      const all = [...gBoxes.values()];
      const top = all.reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a));
      const first = { x: gAt.x + top.x, y: gAt.y + top.y, w: top.w, h: top.h };
      canvas?.animateTo(graphView(graphRect, first, p.unit ? boxOf(p.unit) : null, freeSpace(), limits, { pad: phone ? 16 : 32 }));
    });
  });
  // 方塊上的按鈕：到逐字稿的那個單位（模式還是討論點，這個討論點的單位還是標著）
  function locate(id: string) {
    section = 'article';
    graphFocus = null;
    graph?.unpick();
    focusId = id;
    goToUnit(id);
  }
  // 點文章裡的單位：討論點模式下，在討論點裡的單位就到圖上它的方塊：現在選的那個有它就留著，不然選第一個有它的；
  // 等一下才移（連點兩下是從這一句播影片，不移）。不在任何討論點的只標成焦點；
  // 其他模式只有標出來的單位可以點（標成焦點），其他的不理
  const CLICK_WAIT = 220;
  let clickTimer: ReturnType<typeof setTimeout> | null = null;
  function cancelClick() {
    if (clickTimer) clearTimeout(clickTimer);
    clickTimer = null;
  }
  function clickUnit(id: string) {
    if (mode !== 'chains') {
      if (lit?.has(id)) focusId = id;
      return;
    }
    cancelClick();
    focusId = id;
    hover = null;
    const cs = chainsOf.get(id);
    if (!cs) return;
    clickTimer = setTimeout(() => {
      clickTimer = null;
      showPoint(chain && cs.includes(chain.id) ? chain.id : cs[0], id);
    }, CLICK_WAIT);
  }
  // 面板清單裡點一個單位（主張的依據、攻擊和回應）：移到那個單位
  function chainUnit(id: string) {
    focusId = id;
    goToUnit(id);
  }
  function selectIdea(key: string) {
    if (selected?.kind === 'idea' && selected.key === key) return cancel();
    selected = { kind: 'idea', key };
    hover = null;
    ideaAt = 0;
    const first = ideaOf(key)?.ids[0];
    focusId = first ?? null;
    if (first) goToUnit(first);
  }
  function stepIdea(by: number) {
    if (!idea?.ids.length) return;
    const n = idea.ids.length;
    ideaAt = (((ideaAt + by) % n) + n) % n; // 一個圈：最後一句的下一句是第一句
    focusId = idea.ids[ideaAt];
    goToUnit(focusId);
  }
  // 攻擊：點矩陣的一格看它的第一句；上一句、下一句換攻擊。都移到那一句攻擊
  function showAttack(i: number) {
    attackAt = i;
    hover = null;
    const id = attackItems[i]?.attack.id;
    focusId = id ?? null;
    if (id) goToUnit(id);
  }
  function selectCell(a: string, t: string) {
    selected = { kind: 'attack', a, t };
    showAttack(0);
  }
  // ---- 連線 ----
  // child 回應 parent
  type Edge = { key: string; d: string; mid: { x: number; y: number }; child: string; parent: string };
  // 要畫的連線（回應的單位 → 被回應的單位）：攻擊是每個回應到那一句攻擊；討論點（線在它的圖上）和主張不畫線
  let pairs = $derived.by<[string, string][]>(() => {
    if (attack) return attack.replies.map((r) => [r.id, attack.attack.id] as [string, string]);
    return [];
  });
  let edges = $derived.by<Edge[]>(() => {
    const x0 = article.x - 14;
    return pairs.flatMap(([id, p]) => {
      const a = unitBox.get(id);
      const b = unitBox.get(p);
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
  type UnitCard = { id: string; left: number; top?: number; bottom?: number; card: NonNullable<ReturnType<ExploreSource['card']>> };
  let unitTip = $state<UnitCard | null>(null);
  let tipTimer: ReturnType<typeof setTimeout> | null = null;
  function hideTip() {
    if (tipTimer) clearTimeout(tipTimer);
    tipTimer = null;
    unitTip = null;
  }
  function hoverUnit(id: string, el: HTMLElement) {
    hideTip();
    if (!app.card(id)) return;
    tipTimer = setTimeout(() => {
      tipTimer = null;
      const card = app.card(id);
      const r = el.getClientRects()[0];
      if (!card || !r) return;
      // 放在這一句開頭的下面；下面放不下就放上面；不超出視窗，也不蓋到展開的面板
      const W = 300;
      const H = card.fn.changed || card.topic.changed || card.fn.jev || card.topic.jev ? 190 : 140;
      const panel = panelOpen && !phone ? document.getElementById('explore-panel')?.getBoundingClientRect() : null;
      const minLeft = panel ? panel.right + 8 : 8;
      const left = Math.max(minLeft, Math.min(r.left, window.innerWidth - W - 8));
      unitTip = r.bottom + 8 + H <= window.innerHeight ? { id, left, top: r.bottom + 8, card } : { id, left, bottom: window.innerHeight - r.top + 8, card };
    }, CARD_DELAY);
  }
  function leaveUnit(id: string) {
    if (unitTip?.id === id || tipTimer) hideTip();
  }
  // 畫布動了（拖曳、滾輪、縮放、從面板移動、跟隨）就收起來，也不再等著打開
  $effect(() => {
    void view;
    untrack(() => (tipTimer || unitTip) && hideTip());
  });
  onMount(() => () => (hideTip(), cancelClick()));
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
    const f = untrack(() => focusId);
    const fr = f ? document.querySelector(`[data-unit="${f}"]`)?.getClientRects()[0] : null;
    cardAt = placeCard({ x: h.x, y: h.y }, { w: r.width, h: r.height }, { w: window.innerWidth, h: window.innerHeight }, { avoid: fr ? [{ x: fr.left, y: fr.top, w: fr.width, h: fr.height }] : [] });
  });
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
    follow = false;
    canvas?.stop();
    view = bound({ ...view, x: vp.w / 2 - p.x * view.k, y: vp.h / 2 - p.y * view.k });
  }
  // 小地圖畫看得到的那一區：圖這一區是每個方塊（講者的顏色），四邊留一點空白
  let mapAt = $derived(inGraph ? { x: gAt.x - GRAPH_PAD, y: gAt.y - GRAPH_PAD } : { x: 0, y: 0 });
  let mapWorld = $derived<Size>(inGraph ? { w: gSize.w + 2 * GRAPH_PAD, h: gSize.h + 2 * GRAPH_PAD } : world);
  const inMap = (r: Rect): Rect => ({ ...r, x: r.x - mapAt.x, y: r.y - mapAt.y });
  let mapParas = $derived(
    inGraph
      ? [...gBoxes].flatMap(([id, b]) => (byId.get(id) ? [{ rect: { x: b.x + GRAPH_PAD, y: b.y + GRAPH_PAD, w: b.w, h: b.h }, color: app.who(byId.get(id)!.speaker).color }] : []))
      : paraBox.map((p) => ({ rect: p.rect, color: app.who(p.speaker).color })),
  );
  let mapPlaying = $derived.by(() => {
    if (!playingId) return null;
    if (!inGraph) return unitBox.get(playingId) ?? null;
    const b = boxOf(playingId);
    return b ? inMap(b) : null;
  });
</script>

<!-- 只有這一頁把畫面延伸到手機的安全區域外：抽屜和上面一列自己留安全區域的空白 -->
<svelte:head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /></svelte:head>

{#snippet videoPart()}
  <div class="ex-video" id="explore-video">
    <Player bind:this={player} {videoId} {onTime} onUnavailable={() => (noSync = true)} />
    {#if noSync}
      <p class="ex-vnote" id="video-no-sync">影片無法跟著文字同步。</p>
    {:else}
      <div class="ex-vbar">
        <button type="button" class="btn small" id="follow" aria-pressed={follow} onclick={toggleFollow}>{follow ? '跟隨中' : '跟隨'}</button>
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
      <button type="button" class="zb" id="zoom-out" aria-label="縮小" onclick={() => zoomBy(0.8)}>−</button>
      <span class="pct" id="zoom-pct">{Math.round(view.k * 100)}%</span>
      <button type="button" class="zb" id="zoom-in" aria-label="放大" onclick={() => zoomBy(1.25)}>＋</button>
      <button type="button" class="zb fit" id="fit-all" aria-label="全部顯示" onclick={fitAll}
        ><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg><span class="lbl">全部顯示</span></button
      >
    </div>
  </header>

  <div class="ex-main">
    <div class="ex-stage">
      <ExploreCanvas bind:this={canvas} bind:view bind:viewport {limits} {bound} onBackground={clear} onUserMove={() => (follow = false)}>
        <div class="ex-layout" bind:this={layout} onfocusin={focusIn}>
          <div class="ex-sec" id="ex-transcript" class:off={inGraph} inert={inGraph}>
          <ExploreArticle {paras} who={app.who} L={app.L} {fnOf} {lit} {focusId} {playingId} inChain={(id) => mode === 'chains' && chainsOf.has(id)} onUnit={clickUnit} onPlay={play} onHover={hoverUnit} onLeave={leaveUnit} />
          <svg class="ex-lines" width={world.w} height={world.h} aria-hidden={edges.length ? undefined : 'true'}>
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
            <div class="ex-sec ex-graph" id="ex-graph" data-point={c.id} class:off={!inGraph} inert={!inGraph} style="left:{gAt.x}px; top:{gAt.y}px">
              {#key c.id}
                <TrackGraph
                  bind:this={graph}
                  chain={c}
                  {byId}
                  who={app.who}
                  fixed
                  focus={graphFocus}
                  playing={playingId}
                  onSeek={videoId && !noSync ? playAt : undefined}
                  onReplied={(list) => (replied = list)}
                  refTitle={(id) => titleOf.get(id) ?? ''}
                  onJump={(point, unit) => showPoint(point, unit)}
                  onLocate={locate}
                  onLayout={(boxes, size) => ((gBoxes = boxes), (gSize = size), (gFor = c.id))}
                />
              {/key}
            </div>
          {/if}
        </div>
      </ExploreCanvas>

      <ExplorePanel {mode} onMode={setMode} bind:open={panelOpen} video={videoId ? videoPart : undefined}>
        {#snippet children(open)}
          {#if mode === 'composition'}
            <Switcher id="section" prevLabel="上一種段落" nextLabel="下一種段落" onPrev={app.sections?.length ? () => turnSection(-1) : undefined} onNext={app.sections?.length ? () => turnSection(1) : undefined}>
              {#if app.sections?.length}<span class="count">段落</span> <span class="sw-sub" id="section-name" data-section={only}>{only === 'all' ? '全部' : app.L('section', only)}</span>{:else}發言組成{/if}
            </Switcher>
            {#if open}
              <div class="ep-body ep-comp" id="composition-body">
                <Composition sentences={app.sentences} labels={app.viewLabels} eff={app.eff} cands={app.cands} who={app.who} L={app.L} sections={app.sections} filter={false} bind:only />
              </div>
            {/if}
          {:else if mode === 'chains'}
            <ChainMode {rows} analyzed={app.points !== null} selectedId={chain?.id ?? null} {replied} {byId} who={app.who} onSelect={(id) => showPoint(id)} {open} />
          {:else if mode === 'attacks'}
            <AttackMode sentences={app.sentences} labels={app.viewLabels} eff={app.eff} L={app.L} cands={app.cands} who={app.who} {cell} items={attackItems} index={attackIdx} {focusId} {open}
              onCell={selectCell} onIndex={showAttack} onBack={clear} onUnit={chainUnit} onPlay={play} />
          {:else if mode === 'conclusion'}
            <ConclusionMode summary={app.summary} who={app.who} selected={selected?.kind === 'idea' ? selected.key : null} at={ideaAt} units={ideaUnits} {focusId} {open}
              onIdea={selectIdea} onStep={stepIdea} onUnit={chainUnit} onPlay={play} onCancel={cancel} />
          {/if}
        {/snippet}
      </ExplorePanel>

      {#if !phone}<ExploreMinimap world={mapWorld} {vp} view={{ k: view.k, x: view.x + mapAt.x * view.k, y: view.y + mapAt.y * view.k }} paras={mapParas} bands={inGraph ? [] : bands} marks={inGraph ? [] : marks} playing={mapPlaying} onJump={(p) => jump({ x: p.x + mapAt.x, y: p.y + mapAt.y })} />{/if}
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
          <span class="uc-v" data-value={f.value}>{app.L(kind, f.value)}</span>
          {#if f.conf !== undefined || f.rechecked}<span class="uc-conf">{[f.conf !== undefined ? `信心 ${pct(f.conf)}` : '', f.rechecked ? 'Haiku已複查' : ''].filter(Boolean).join('・')}</span>{/if}
        </div>
        {#if f.jev !== undefined}<p class="uc-model" data-jev={kind}>Haiku 重選，Jev：{app.L(kind, f.jev)}{f.conf !== undefined ? ` ${pct(f.conf)}` : ''}</p>{/if}
        {#if f.changed}<p class="uc-model" data-model={kind}>使用者改過，模型：{app.L(kind, f.model)}{f.conf !== undefined ? ` ${pct(f.conf)}` : ''}</p>{/if}
      {/each}
      {#if videoId && !noSync}<p class="uc-hint" id="unit-card-hint">連點兩下從這句開始放影片</p>{/if}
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
