<script lang="ts">
  import { fmtTime } from '../../shared/segment.ts';
  import type { Paragraph } from '../../shared/explore.ts';
  import type { Who } from '../../client/util.ts';
  import { FN_VAR } from '../../client/util.ts';
  import { tapTwice } from '../../client/double-tap.ts';

  // 探索頁的逐字稿：像一篇文章，一段是一位講者連續說的話；段落種類換的地方有標題。
  // 每個單位是段落裡自己一行的文字，底線是它的類別顏色（只有候選人的單位有類別），可以點；連點兩下從那裡播影片（不會選到文字）。
  // 回應鏈模式下，在鏈裡的單位（inChain）左邊有一條細的記號
  let {
    paras,
    who,
    L,
    fnOf,
    lit,
    focusId,
    playingId = null,
    inChain,
    onUnit,
    onPlay = () => {},
    onHover = () => {},
    onLeave = () => {},
  }: {
    paras: Paragraph[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    /** 單位的類別（使用者改過的優先）；不是候選人就沒有 */
    fnOf: (id: string) => string | undefined;
    /** 選了一條鏈或一項政見時要標出來的單位；null 是沒有選 */
    lit: ReadonlySet<string> | null;
    focusId: string | null;
    /** 影片正在播的單位 */
    playingId?: string | null;
    inChain: (id: string) => boolean;
    onUnit: (id: string) => void;
    /** 連點兩下一句：影片從那裡播 */
    onPlay?: (id: string) => void;
    /** 滑鼠（或筆）移到一句上、離開那一句；觸控不算 */
    onHover?: (id: string, el: HTMLElement) => void;
    onLeave?: (id: string) => void;
  } = $props();

  const nameOf = (w: Who) => (w.mod ? '主持人' : w.name || w.label);
  const key = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onUnit(id);
    }
  };
</script>

<article class="ex-article" class:has-lit={lit !== null} id="ex-article">
  {#each paras as p (p.id)}
    {#if p.heading}<h2 class="ex-section" data-section={p.heading}>{L('section', p.heading)}</h2>{/if}
    {@const w = who(p.speaker)}
    <div class="ex-para" data-para={p.id} data-speaker={p.speaker} style="--c:{w.color}">
      <p class="ex-who"><span class="dot"></span><span class="name">{nameOf(w)}</span><span class="time">{fmtTime(p.start)}</span></p>
      <p class="ex-text">
        {#each p.units as u (u.id)}
          {@const fn = fnOf(u.id)}
          <span
            class="u"
            class:fn={Boolean(fn)}
            class:chain={inChain(u.id)}
            class:lit={lit?.has(u.id)}
            class:focus={focusId === u.id}
            class:playing={playingId === u.id}
            data-unit={u.id}
            data-fn={fn ?? ''}
            style={fn ? `--fn:${FN_VAR[fn] ?? 'var(--other)'}` : ''}
            role="button"
            tabindex="0"
            onclick={() => onUnit(u.id)}
            ondblclick={() => onPlay(u.id)}
            onpointerup={(e) => tapTwice(e, u.id, () => onPlay(u.id))}
            onpointerenter={(e) => e.pointerType !== 'touch' && onHover(u.id, e.currentTarget)}
            onpointerleave={() => onLeave(u.id)}
            onmousedown={(e) => e.detail > 1 && e.preventDefault()}
            onkeydown={(e) => key(e, u.id)}>{u.text}</span
          >
        {/each}
      </p>
    </div>
  {/each}
</article>

<style>
  .ex-article { width: 720px; font-size: 19px; line-height: 1.95; color: var(--ink); }
  .ex-section { margin: 72px 0 8px; font-size: 30px; letter-spacing: -0.01em; }
  .ex-section:first-child { margin-top: 0; }
  .ex-para { margin: 28px 0 0; }
  .ex-who { margin: 0 0 4px; display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--muted); }
  .ex-who .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--c); }
  .ex-who .name { font-weight: 600; color: var(--ink); }
  .ex-text { margin: 0; }
  /* 每個單位自己一行（不接在前一句後面）；底色和框只包住文字 */
  .u { display: block; width: fit-content; max-width: 100%; border-radius: 4px; cursor: pointer; transition: background 0.15s, color 0.15s, opacity 0.15s; }
  .u + .u { margin-top: 6px; }
  .u.fn { text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--fn) 65%, transparent); text-decoration-thickness: 2px; text-underline-offset: 6px; }
  .u:hover { background: var(--accent-tint); }
  /* 回應鏈模式：在鏈裡的單位左邊有一條細的記號（不佔位置，文字不會移動），看得出哪些句子可以點開一條鏈 */
  .u.chain { position: relative; }
  .u.chain::after { content: ''; position: absolute; left: -7px; top: 0.5em; height: 1em; width: 3px; border-radius: 2px; background: color-mix(in srgb, var(--accent) 60%, transparent); pointer-events: none; }
  .has-lit .u:not(.lit) { opacity: 0.28; }
  .has-lit .ex-who, .has-lit .ex-section { opacity: 0.45; }
  .u.lit { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  /* 影片正在播的單位：虛線外框，前面浮著一個 ▶（不佔位置，文字不會移動）；和模式的標示可以同時出現 */
  .u.playing { position: relative; outline: 2px dashed color-mix(in srgb, var(--ink) 55%, transparent); outline-offset: 2px; }
  .u.playing::before { content: '▶'; position: absolute; left: -1.1em; top: 0.1em; font-size: 0.7em; color: var(--accent); pointer-events: none; }
  .has-lit .u.playing:not(.lit) { opacity: 0.7; }
  .u.focus { background: color-mix(in srgb, var(--accent) 30%, transparent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 55%, transparent); }
  /* 鍵盤的焦點：2 px 的焦點色外框（亮、暗兩種都看得清楚），比選了、正在播的標示優先；滑鼠點不會有框 */
  .u:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  /* 手機：欄比較窄，縮放才不用小到看不清楚 */
  @media (max-width: 699px) { .ex-article { width: 400px; } }
</style>
