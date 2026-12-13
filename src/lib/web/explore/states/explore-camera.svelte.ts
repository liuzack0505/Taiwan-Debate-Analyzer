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

export type CameraHost = Pick<ExploreController, 'chain' | 'inGraph' | 'pending' | 'takePending' | 'userMoved'>;

export interface CameraIO {
  animate(to: View, ms?: number): void;
  stop(): void;
  /** 小地圖的寬（0 是沒有）、手機抽屜的上緣（畫布的座標；null 是沒有） */
  overlays(): { map: number; sheetTop: number | null };
}

export const GRAPH_GAP = 320;
export const PANEL_COVER = 432;

export class ExploreCamera {
  view = $state<View>({ x: 0, y: 0, k: 1 });
  vp = $state<Size>({ w: 1, h: 1 });
  world = $state<Size>({ w: 1, h: 1 });
  units = $state<ReadonlyMap<string, Rect>>(new Map());
  article = $state<Rect>({ x: 0, y: 0, w: 720, h: 1 });
  graph = $state<{ for: string; boxes: ReadonlyMap<string, GraphBox>; size: Size }>({
    for: '',
    boxes: new Map(),
    size: { w: 1, h: 1 },
  });
  panelOpen = $state(true);
  ready = $state(false);

  phone = $derived(isPhone(this.vp.w));
  graphAt = $derived.by(() => {
    const first = this.#chain?.ids.flatMap((id) => this.units.get(id) ?? [])[0];
    return { x: this.article.x + this.article.w + GRAPH_GAP, y: first?.y ?? 0 };
  });
  graphRect = $derived<Rect>({ ...this.graphAt, w: this.graph.size.w, h: this.graph.size.h });
  section = $derived<Rect>(this.#inGraph ? this.graphRect : { x: 0, y: 0, w: this.world.w, h: this.world.h });
  limits = $derived({ min: Math.min(0.5, fitView(this.section, this.vp, { max: 1 }).k * 0.9), max: 2.5 });
  /** 左邊要放得下回應的連線；手機的連線彎得比較小，留得也少 */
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

  freeSpace(): Space {
    const { map, sheetTop } = this.#io.overlays();
    const { w, h } = this.vp;
    const left = this.panelOpen && !this.phone && w > 1000 ? PANEL_COVER : 0;
    const right = this.phone ? w : w - (map ? map + 32 : 16);
    const bottom = this.phone && sheetTop !== null ? Math.max(h * 0.3, sheetTop - 8) : h;
    return { left, right, top: 0, bottom };
  }

  boxOf(id: string): Rect | null {
    const b = this.graph.boxes.get(id);
    return b ? { x: this.graphAt.x + b.x, y: this.graphAt.y + b.y, w: b.w, h: b.h } : null;
  }

  start(): void {
    this.view = firstView({ x: this.article.x, w: this.article.w }, this.freeSpace(), { pad: this.phone ? 16 : 24 });
    this.ready = true;
  }

  bound(v: View): View {
    return this.ready ? clampView(v, this.section, this.freeSpace()) : v;
  }

  moveToUnit(id: string): void {
    const v = this.#columnAt(id);
    if (v) this.#io.animate(v);
  }

  follow(id: string, always = false): void {
    const b = this.units.get(id);
    const v = this.#columnAt(id);
    if (!this.ready || !b || !v || this.#host.inGraph || (!always && this.#inView(b))) return;
    this.#io.animate(v);
  }

  focusUnit(id: string): void {
    const b = this.units.get(id);
    if (!b || this.#inView(b)) return;
    this.#host.userMoved();
    const s = this.freeSpace();
    const left = b.x * this.view.k + this.view.x;
    if (left < s.left || left >= s.right) return this.moveToUnit(id);
    this.#io.animate({ ...this.view, y: (s.top + s.bottom) / 2 - (b.y + b.h / 2) * this.view.k });
  }

  fitAll(): void {
    this.#host.userMoved();
    const s = this.freeSpace();
    const v = fitView(this.section, { w: s.right - s.left, h: s.bottom - s.top }, { max: 1 });
    this.#io.animate({ ...v, x: v.x + s.left, y: v.y + s.top });
  }

  zoomBy(f: number): void {
    this.#host.userMoved();
    this.#io.animate(zoomAt(this.view, { x: this.vp.w / 2, y: this.vp.h / 2 }, f, this.limits), 180);
  }

  jump(p: { x: number; y: number }): void {
    this.#host.userMoved();
    this.#io.stop();
    this.view = this.bound({
      ...this.view,
      x: this.vp.w / 2 - p.x * this.view.k,
      y: this.vp.h / 2 - p.y * this.view.k,
    });
  }

  /** 在 $effect 裡呼叫：讀的值（pending、討論點、量好的圖、ready）變了會再跑 */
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

  #inView(r: Rect): boolean {
    const s = this.freeSpace();
    const { k, x, y } = this.view;
    const top = r.y * k + y;
    const bottom = (r.y + r.h) * k + y;
    const left = r.x * k + x;
    return top >= s.top + 40 && bottom <= s.bottom - 40 && left >= s.left && left < s.right;
  }
}
