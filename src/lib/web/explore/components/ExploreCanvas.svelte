<script lang="ts">
  import type { Snippet } from 'svelte';
  import { between, zoomAt, type Limits, type View } from '../../shared/utils/camera.ts';

  // 可以拖曳移動、縮放的畫布（像 Figma）：拖曳或滾輪移動；Ctrl／⌘ + 滾輪或觸控板、觸控螢幕的兩指縮放，以指標為中心。
  // 內容放在一個用 transform 移動和縮放的「世界」裡；移動中才開 will-change，停下來後字會重新畫清楚
  let {
    view = $bindable(),
    limits,
    children,
    onBackground = () => {},
    onUserMove = () => {},
    viewport = $bindable(null),
    bound = (v) => v,
  }: {
    view: View;
    limits: Limits;
    children: Snippet;
    /** 點在空白的地方（不是單位、按鈕、連結或連線） */
    onBackground?: () => void;
    /** 使用者自己拖曳、滾輪或兩指縮放移動了畫布（不含 animateTo） */
    onUserMove?: () => void;
    viewport?: HTMLDivElement | null;
    /** 使用者拖曳、滾輪或兩指縮放之後的視角要留在哪裡（探索頁：留在看得到的那一區）；animateTo 不經過它 */
    bound?: (v: View) => View;
  } = $props();

  let moving = $state(false);
  let stopTimer: ReturnType<typeof setTimeout> | null = null;
  function nudge() {
    moving = true;
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = setTimeout(() => (moving = false), 160);
  }

  // 動畫移到另一個視角（約 250 毫秒）
  let anim = 0;
  export function animateTo(to: View, ms = 260) {
    const from = { ...view };
    const id = ++anim;
    const t0 = performance.now();
    const step = (now: number) => {
      if (id !== anim) return;
      const t = Math.min(1, (now - t0) / ms);
      view = between(from, to, t);
      nudge();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  export const stop = () => anim++;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = viewport!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // 滾輪：Ctrl／⌘（觸控板兩指縮放也會帶 Ctrl）是縮放，其他是移動
  $effect(() => {
    const el = viewport;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stop();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      if (e.ctrlKey || e.metaKey) view = bound(zoomAt(view, local(e), Math.exp(-e.deltaY * unit * 0.01), limits));
      else view = bound({ ...view, x: view.x - e.deltaX * unit, y: view.y - e.deltaY * unit });
      nudge();
      onUserMove();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  // 鍵盤把焦點移到畫面外的單位或連線時，瀏覽器會捲動畫布（overflow: hidden 也會），畫布的座標（view）就不對了。
  // 捲回 0；要不要移動畫布由外面決定（探索頁把有焦點的單位移到沒被面板蓋住的地方）
  function scrolled() {
    const el = viewport;
    if (!el || (!el.scrollLeft && !el.scrollTop)) return;
    el.scrollLeft = 0;
    el.scrollTop = 0;
  }

  // 拖曳移動；兩根手指縮放。移動超過 4 點才算拖曳，拖曳後放開不算點擊
  const pointers = new Map<number, { x: number; y: number }>();
  let dragFrom: { x: number; y: number; vx: number; vy: number } | null = null;
  let dragged = false;
  let pinch: { d: number; k: number } | null = null;
  let grabbing = $state(false); // 正在拖曳（游標換成抓著的手）
  const dist = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    pointers.set(e.pointerId, local(e));
    stop();
    if (pointers.size === 2) {
      pinch = { d: dist(), k: view.k };
      dragFrom = null;
    } else {
      dragFrom = { ...local(e), vx: view.x, vy: view.y };
      dragged = false;
    }
  }
  function move(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      view = bound(zoomAt(view, mid, (pinch.k * (dist() / pinch.d)) / view.k, limits));
      dragged = true;
      nudge();
      onUserMove();
      return;
    }
    if (!dragFrom) return;
    const dx = p.x - dragFrom.x;
    const dy = p.y - dragFrom.y;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    if (!dragged) viewport!.setPointerCapture(e.pointerId);
    dragged = true;
    grabbing = true;
    view = bound({ ...view, x: dragFrom.vx + dx, y: dragFrom.vy + dy });
    nudge();
    onUserMove();
  }
  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) {
      dragFrom = null;
      grabbing = false;
    }
  }
  // 拖曳之後的點擊不算；點在空白的地方告訴外面
  function clickCapture(e: MouseEvent) {
    if (dragged) {
      e.stopPropagation();
      e.preventDefault();
      dragged = false;
      return;
    }
    const t = e.target as Element;
    if (
      !t.closest(
        '[data-unit], [data-point-unit], [data-idea], [data-edge], button, a, select, input, label, summary, [role="button"]',
      )
    )
      onBackground();
  }
</script>

<div
  class="ex-viewport"
  class:dragging={grabbing}
  bind:this={viewport}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onclickcapture={clickCapture}
  onscroll={scrolled}
  role="application"
  aria-label="辯論的畫布：拖曳移動，Ctrl 加滾輪縮放"
>
  <div class="ex-world" class:moving style="transform: translate({view.x}px, {view.y}px) scale({view.k})">
    {@render children()}
  </div>
</div>

<style>
  .ex-viewport { position: relative; overflow: hidden; width: 100%; height: 100%; cursor: grab; touch-action: none; background: var(--paper); }
  .ex-viewport.dragging { cursor: grabbing; }
  .ex-world { position: absolute; top: 0; left: 0; transform-origin: 0 0; }
  .ex-world.moving { will-change: transform; }
</style>
