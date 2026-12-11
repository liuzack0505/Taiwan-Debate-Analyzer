// 探索頁的相機：畫布的視角（view）和什麼時候、移到哪裡。
// 頁面量位置（單位、文章欄、討論點的圖、小地圖、手機的抽屜）交給這裡，畫面照 view 畫；這裡不碰 DOM。
// 規則：
// - 沒被蓋住的空白（freeSpace）：左邊扣掉展開的面板（寬的視窗才有），右邊扣掉小地圖，手機的下面扣掉抽屜。
// - 移到一個單位：文章欄放在空白的正中間，縮放到欄寬放得下（不小於看得清楚的縮放），單位在空白的高度中間。
// - 跟隨正在播的單位：已經看得到就不動（always 才移）；看的是討論點的圖時不動。
// - 鍵盤焦點移到看不到的單位：只上下移到空白的中間，縮放不變；在左右的外面才整個移過去。
// - 討論點的圖量好了才移過去（控制器的 pending），放在空白裡、從圖的最上面或標出來的方塊開始。
// - 使用者拖曳、縮放、全部顯示、小地圖：都留在看得到的那一區（逐字稿或圖），而且不再跟隨。
import { untrack } from 'svelte';
import {
  centerColumn,
  clampView,
  firstView,
  fitView,
  graphView,
  isPhone,
  READABLE_K,
  zoomAt,
  type Rect,
  type Size,
  type Space,
  type View,
} from '../../shared/utils/camera.ts';
import type { GraphBox } from '../../shared/utils/track-graph.ts';
import type { ExploreController } from './explore-controller.svelte.ts';

/** 相機從控制器讀的部分（測試可以給一個普通的物件） */
export type CameraHost = Pick<ExploreController, 'chain' | 'inGraph' | 'pending' | 'takePending' | 'userMoved'>;

export interface CameraIO {
  /** 動畫移到這個視角 */
  animate(to: View, ms?: number): void;
  /** 停下正在跑的動畫 */
  stop(): void;
  /** 現在蓋在畫布上的東西：小地圖的寬（0 是沒有）、手機抽屜的上緣（畫布的座標；null 是沒有） */
  overlays(): { map: number; sheetTop: number | null };
}

/** 討論點的圖在文章欄右邊多遠 */
export const GRAPH_GAP = 320;
/** 寬的視窗上展開的面板蓋住畫布左邊的寬度 */
export const PANEL_COVER = 432;

export class ExploreCamera {
  view = $state<View>({ x: 0, y: 0, k: 1 });
  /** 畫布（視窗裡看得到的那一塊）的大小 */
  vp = $state<Size>({ w: 1, h: 1 });
  /** 量好的：整個畫布、每個單位（第一行）、文章欄（畫布的座標） */
  world = $state<Size>({ w: 1, h: 1 });
  units = $state<ReadonlyMap<string, Rect>>(new Map());
  article = $state<Rect>({ x: 0, y: 0, w: 720, h: 1 });
  /** 量好的討論點的圖：是哪一個討論點的（for）、每個方塊在圖裡的位置、圖的大小 */
  graph = $state<{ for: string; boxes: ReadonlyMap<string, GraphBox>; size: Size }>({
    for: '',
    boxes: new Map(),
    size: { w: 1, h: 1 },
  });
  panelOpen = $state(true);
  /** 第一次放好視角了 */
  ready = $state(false);

  phone = $derived(isPhone(this.vp.w));
  /** 圖這一區的左上角：文章欄的右邊，和這個討論點的第一個單位一樣高 */
  graphAt = $derived.by(() => {
    const first = this.#chain?.ids.flatMap((id) => this.units.get(id) ?? [])[0];
    return { x: this.article.x + this.article.w + GRAPH_GAP, y: first?.y ?? 0 };
  });
  graphRect = $derived<Rect>({ ...this.graphAt, w: this.graph.size.w, h: this.graph.size.h });
  /** 看得到的那一區：拖曳、縮放和「全部顯示」都在它裡面 */
  section = $derived<Rect>(this.#inGraph ? this.graphRect : { x: 0, y: 0, w: this.world.w, h: this.world.h });
  limits = $derived({ min: Math.min(0.5, fitView(this.section, this.vp, { max: 1 }).k * 0.9), max: 2.5 });
  /** 文章欄兩邊留的空白：左邊要放得下回應的連線；手機的連線彎得比較小，留得也少 */
  #columnPad = $derived(this.phone ? 40 : 72);

  #host: CameraHost;
  #io: CameraIO;
  // 欄位的 $derived 在建構子之前就寫好：經過 getter 讀控制器
  get #chain() {
    return this.#host.chain;
  }
  get #inGraph() {
    return this.#host.inGraph;
  }

  constructor(host: CameraHost, io: CameraIO) {
    this.#host = host;
    this.#io = io;
  }

  /** 畫布上沒被蓋住的地方（照現在的位置算） */
  freeSpace(): Space {
    const { map, sheetTop } = this.#io.overlays();
    const { w, h } = this.vp;
    const left = this.panelOpen && !this.phone && w > 1000 ? PANEL_COVER : 0;
    const right = this.phone ? w : w - (map ? map + 32 : 16);
    const bottom = this.phone && sheetTop !== null ? Math.max(h * 0.3, sheetTop - 8) : h;
    return { left, right, top: 0, bottom };
  }

  /** 圖上一個方塊在畫布上的位置；還沒量到是 null */
  boxOf(id: string): Rect | null {
    const b = this.graph.boxes.get(id);
    return b ? { x: this.graphAt.x + b.x, y: this.graphAt.y + b.y, w: b.w, h: b.h } : null;
  }

  /** 第一次量好之後：文章欄放進面板和小地圖中間的空白，不超過 100%，從最上面開始 */
  start(): void {
    this.view = firstView({ x: this.article.x, w: this.article.w }, this.freeSpace(), { pad: this.phone ? 16 : 24 });
    this.ready = true;
  }

  /** 使用者拖曳或縮放之後的視角：留在看得到的那一區 */
  bound(v: View): View {
    return this.ready ? clampView(v, this.section, this.freeSpace()) : v;
  }

  moveToUnit(id: string): void {
    const v = this.#columnAt(id);
    if (v) this.#io.animate(v);
  }

  /** 跟著正在播的單位：看得到就不動（always 才移）；看的是圖的時候不動 */
  follow(id: string, always = false): void {
    const b = this.units.get(id);
    const v = this.#columnAt(id);
    if (!this.ready || !b || !v || this.#host.inGraph || (!always && this.#inView(b))) return;
    this.#io.animate(v);
  }

  /** 鍵盤把焦點移到一個單位：不在空白裡（例如在手機的抽屜下面）就移到空白的高度中間，縮放不變 */
  focusUnit(id: string): void {
    const b = this.units.get(id);
    if (!b || this.#inView(b)) return;
    this.#host.userMoved();
    const s = this.freeSpace();
    const left = b.x * this.view.k + this.view.x;
    if (left < s.left || left >= s.right) return this.moveToUnit(id);
    this.#io.animate({ ...this.view, y: (s.top + s.bottom) / 2 - (b.y + b.h / 2) * this.view.k });
  }

  /** 全部顯示：看得到的那一區放進沒被蓋住的空間 */
  fitAll(): void {
    this.#host.userMoved();
    const s = this.freeSpace();
    const v = fitView(this.section, { w: s.right - s.left, h: s.bottom - s.top }, { max: 1 });
    this.#io.animate({ ...v, x: v.x + s.left, y: v.y + s.top });
  }

  /** 以畫布中間為中心縮放 */
  zoomBy(f: number): void {
    this.#host.userMoved();
    this.#io.animate(zoomAt(this.view, { x: this.vp.w / 2, y: this.vp.h / 2 }, f, this.limits), 180);
  }

  /** 小地圖點的地方（畫布的座標）放到畫布中間 */
  jump(p: { x: number; y: number }): void {
    this.#host.userMoved();
    this.#io.stop();
    this.view = this.bound({
      ...this.view,
      x: this.vp.w / 2 - p.x * this.view.k,
      y: this.vp.h / 2 - p.y * this.view.k,
    });
  }

  /**
   * 控制器等著移到圖，而且這個討論點的圖量好了：移過去（拿走等著的那一次）。
   * 在 $effect 裡呼叫：讀的值（pending、討論點、量好的圖、ready）變了會再跑
   */
  showPendingGraph(): void {
    const chain = this.#host.chain;
    if (!this.#host.pending || !chain || this.graph.for !== chain.id || !this.ready || !this.graph.boxes.size) return;
    untrack(() => {
      const unit = this.#host.takePending()?.unit ?? null;
      const top = [...this.graph.boxes.values()].reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a));
      const first = { x: this.graphAt.x + top.x, y: this.graphAt.y + top.y, w: top.w, h: top.h };
      this.#io.animate(
        graphView(this.graphRect, first, unit ? this.boxOf(unit) : null, this.freeSpace(), this.limits, {
          pad: this.phone ? 16 : 32,
        }),
      );
    });
  }

  #columnAt(id: string): View | null {
    const b = this.units.get(id);
    if (!b) return null;
    return centerColumn({ x: this.article.x, w: this.article.w }, b.y + b.h / 2, this.freeSpace(), this.limits, {
      pad: this.#columnPad,
      minK: READABLE_K,
    });
  }

  /** 這個單位在沒被蓋住的空白裡（上下各留 40） */
  #inView(r: Rect): boolean {
    const s = this.freeSpace();
    const { k, x, y } = this.view;
    const top = r.y * k + y;
    const bottom = (r.y + r.h) * k + y;
    const left = r.x * k + x;
    return top >= s.top + 40 && bottom <= s.bottom - 40 && left >= s.left && left < s.right;
  }
}
