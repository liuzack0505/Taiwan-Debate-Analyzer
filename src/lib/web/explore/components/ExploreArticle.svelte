<script lang="ts">
  import { fmtTime } from '#lib/rule/segment.ts';
  import type { Paragraph } from '../utils/explore-layout.ts';
  import type { Who } from '../../util.ts';
  import { FN_VAR } from '../../util.ts';
  import { tapTwice } from '../utils/double-tap.ts';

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
    fnOf: (id: string) => string | undefined;
    lit: ReadonlySet<string> | null;
    focusId: string | null;
    playingId?: string | null;
    inChain: (id: string) => boolean;
    onUnit: (id: string) => void;
    onPlay?: (id: string) => void;
    onHover?: (id: string, el: HTMLElement) => void;
    onLeave?: (id: string) => void;
  } = $props();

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
      <p class="ex-who"><span class="dot"></span><span class="name">{w.displayName}</span><span class="time">{fmtTime(p.start)}</span></p>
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
  /* 底色和框只包住文字 */
  .u { display: block; width: fit-content; max-width: 100%; border-radius: 4px; cursor: pointer; transition: background 0.15s, color 0.15s, opacity 0.15s; }
  .u + .u { margin-top: 6px; }
  .u.fn { text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--fn) 65%, transparent); text-decoration-thickness: 2px; text-underline-offset: 6px; }
  .u:hover { background: var(--accent-tint); }
  /* 不佔位置，文字不會移動 */
  .u.chain { position: relative; }
  .u.chain::after { content: ''; position: absolute; left: -7px; top: 0.5em; height: 1em; width: 3px; border-radius: 2px; background: color-mix(in srgb, var(--accent) 60%, transparent); pointer-events: none; }
  .has-lit .u:not(.lit) { opacity: 0.28; }
  .has-lit .ex-who, .has-lit .ex-section { opacity: 0.45; }
  .u.lit { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .u.playing { position: relative; outline: 2px dashed color-mix(in srgb, var(--ink) 55%, transparent); outline-offset: 2px; }
  .u.playing::before { content: '▶'; position: absolute; left: -1.1em; top: 0.1em; font-size: 0.7em; color: var(--accent); pointer-events: none; }
  .has-lit .u.playing:not(.lit) { opacity: 0.7; }
  .u.focus { background: color-mix(in srgb, var(--accent) 30%, transparent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 55%, transparent); }
  .u:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  /* 手機：欄比較窄，縮放才不用小到看不清楚 */
  @media (max-width: 699px) { .ex-article { width: 400px; } }
</style>
