<script lang="ts">
  import type { Rect, Size, View } from '../../shared/utils/camera.ts';

  // 小地圖：整個畫布縮小（寬和高各自縮放，長長的逐字稿也放得下）。段落是細條（講者顏色），段落種類是底色，
  // 選了的鏈或主張的單位有記號，框是目前看得到的地方；點或拖曳就把畫布移到那裡
  let {
    world,
    vp,
    view,
    paras,
    bands,
    marks,
    playing = null,
    onJump,
  }: {
    world: Size;
    vp: Size;
    view: View;
    paras: { rect: Rect; color: string }[];
    bands: { y: number; h: number; kind: string; label: string }[];
    marks: Rect[];
    /** 影片正在播的單位 */
    playing?: Rect | null;
    /** 畫布上的一點（世界座標）移到視窗中間 */
    onJump: (p: { x: number; y: number }) => void;
  } = $props();

  const W = 132;
  let H = $derived(Math.max(160, Math.min(380, vp.h * 0.45)));
  let sx = $derived(W / Math.max(1, world.w));
  let sy = $derived(H / Math.max(1, world.h));
  let frame = $derived({
    x: (-view.x / view.k) * sx,
    y: (-view.y / view.k) * sy,
    w: (vp.w / view.k) * sx,
    h: (vp.h / view.k) * sy,
  });

  let svg = $state<SVGSVGElement | null>(null);
  let dragging = false;
  function jump(e: PointerEvent) {
    const r = svg!.getBoundingClientRect();
    onJump({ x: (e.clientX - r.left) / sx, y: (e.clientY - r.top) / sy });
  }
</script>

<div class="minimap" id="ex-minimap" aria-label="小地圖">
  <svg
    bind:this={svg}
    width={W}
    height={H}
    role="slider"
    aria-label="畫布的位置"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round((frame.y / H) * 100)}
    tabindex="-1"
    onpointerdown={(e) => {
      dragging = true;
      svg!.setPointerCapture(e.pointerId);
      jump(e);
    }}
    onpointermove={(e) => dragging && jump(e)}
    onpointerup={() => (dragging = false)}
  >
    {#each bands as b (b.y)}<rect class="band" data-band={b.kind} x="0" y={b.y * sy} width={W} height={Math.max(1, b.h * sy)}><title>{b.label}</title></rect>{/each}
    {#each paras as p, i (i)}<rect x={p.rect.x * sx} y={p.rect.y * sy} width={Math.max(2, p.rect.w * sx)} height={Math.max(1, p.rect.h * sy - 0.5)} fill={p.color} opacity="0.55" />{/each}
    {#each marks as m, i (i)}<rect class="mark" data-mark x={m.x * sx - 2} y={m.y * sy - 1} width={Math.max(5, m.w * sx + 4)} height={Math.max(3, m.h * sy + 2)} />{/each}
    {#if playing}<rect class="play-mark" id="minimap-playing" x={0} y={playing.y * sy - 1} width={W} height={Math.max(3, playing.h * sy + 2)} />{/if}
    <rect class="frame" x={frame.x} y={frame.y} width={frame.w} height={frame.h} />
  </svg>
</div>

<style>
  .minimap { position: absolute; right: 16px; bottom: 16px; padding: 8px; background: color-mix(in srgb, var(--surface) 92%, transparent); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow); backdrop-filter: blur(12px); }
  svg { display: block; cursor: pointer; touch-action: none; }
  .band { fill: var(--other-tint); }
  .band[data-band='question'] { fill: var(--defense-tint); }
  .band[data-band='cross'] { fill: var(--attack-tint); }
  .mark { fill: var(--accent); }
  .play-mark { fill: none; stroke: var(--ink); stroke-width: 1.5; }
  .frame { fill: color-mix(in srgb, var(--accent) 10%, transparent); stroke: var(--accent); stroke-width: 1.5; }
</style>
