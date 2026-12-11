<script lang="ts">
  import { fmtTime, turnPointRange } from '#lib/rule/segment.ts';
  import { turns } from '#lib/rule/turns.ts';
  import type { Cue } from '#lib/definition/type/cue.ts';
  import type { Mark } from '#lib/definition/type/speaker.ts';
  import type { Who } from '../../../util.ts';

  // 逐字稿：依講者分段，標出目前播放的那一句，可以跟著播放捲動。
  // editable = false（唯讀，例如之後的公開網站）時：沒有換人選單、標題不能點也不能拖，點文字只會跳到影片該處；這個元件本身從不呼叫 API
  let {
    cues,
    speakers,
    turnMarks = [],
    checkAt = new Set<number>(),
    who,
    editable = false,
    current = -1,
    following = true,
    scrollNonce = 0,
    onSeek = () => {},
    onPick = () => {},
    onRemove = () => {},
    onMove = () => {},
    onUserScroll = () => {},
  }: {
    cues: Cue[];
    speakers: string[];
    turnMarks?: Mark[];
    checkAt?: Set<number>; // 發言順序的提醒：這幾輪的標題旁加「請檢查」
    who: (id: string) => Who;
    editable?: boolean;
    current?: number;
    following?: boolean;
    scrollNonce?: number; // 改變它就強制捲到目前這一句（按「跟隨播放」）
    onSeek?: (i: number) => void;
    onPick?: (i: number, anchor: HTMLElement) => void; // 點一句的文字（或第一段的標題）：開換人選單
    onRemove?: (i: number) => void;
    onMove?: (from: number, to: number) => void;
    onUserScroll?: () => void;
  } = $props();

  let box: HTMLDivElement;
  let autoScrollAt = 0;

  const skipWhy = (cue: Cue | undefined) =>
    cue?.trimReason && cue.trimReason !== '使用者標記略過' ? `：${cue.trimReason}` : '';
  let ts = $derived(
    turns(
      cues,
      speakers,
      cues.map((c) => Boolean(c.trimmed)),
    ),
  );
  let suggestedAt = $derived(new Set(turnMarks.filter((m) => m.suggested).map((m) => m.cue)));
  let unknownAt = $derived(new Set(turnMarks.filter((m) => m.unknown).map((m) => m.cue))); // 說話者辨識建議、但不知道是誰：要使用者選
  let pointAt = $derived(new Set(turnMarks.map((m) => m.cue)));

  // 目前這一句換了（或按了跟隨播放）：跟隨中就把它捲到中間（講者標題列 sticky，會蓋住頂端）
  $effect(() => {
    void scrollNonce;
    const i = current;
    if (!following || i < 0 || !box) return;
    const el = box.querySelector<HTMLElement>(`.line[data-i="${i}"]`);
    if (!el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const headroom = 48;
    if (r.top < b.top + headroom || r.bottom > b.bottom) {
      autoScrollAt = Date.now();
      box.scrollTo({ top: box.scrollTop + (r.top - b.top) - box.clientHeight / 2, behavior: 'smooth' });
    }
  });

  // 使用者自己捲動逐字稿時，暫停自動跟隨
  const userScroll = () => {
    if (Date.now() - autoScrollAt < 800) return;
    onUserScroll();
  };

  export function scrollToTurn(from: number) {
    const el = box?.querySelector<HTMLElement>(`#turn-${from}`);
    if (el) box.scrollTo({ top: el.offsetTop - box.offsetTop, behavior: 'smooth' });
  }

  // 頁面捲到逐字稿，逐字稿捲到這一句，並把焦點放在這一句（短暫標示）
  let focusAt = $state(-1);
  let focusTimer: ReturnType<typeof setTimeout> | undefined;
  export function focusLine(i: number) {
    const line = box?.querySelector<HTMLElement>(`.line[data-i="${i}"]`);
    if (!line) return;
    autoScrollAt = Date.now();
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const b = box.getBoundingClientRect();
    const r = line.getBoundingClientRect();
    box.scrollTo({ top: box.scrollTop + (r.top - b.top) - 56, behavior: 'smooth' }); // 講者標題列 sticky，留一點位置
    line.focus({ preventScroll: true });
    focusAt = i;
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => (focusAt = -1), 2000);
  }

  function clickLine(e: MouseEvent, i: number) {
    const t = e.target as HTMLElement;
    if (t.closest('.txt') && editable) return onPick(i, t.closest('.line') as HTMLElement);
    if (t.closest('.txt, [data-seek]')) onSeek(i);
  }

  // 拖曳標題移動換人點：丟在哪一句，換人點就移到那一句（只能在前後兩個換人點之間）
  let drag = $state<{ from: number; lo: number; hi: number } | null>(null);
  let dropAt = $state(-1);
  const lineOf = (e: DragEvent) => {
    const line = (e.target as HTMLElement).closest?.('.line') as HTMLElement | null;
    const i = line ? Number(line.dataset.i) : -1;
    return drag && line && i > drag.lo && i < drag.hi && i !== drag.from ? i : -1;
  };
  function dragStart(e: DragEvent, from: number) {
    const range = editable ? turnPointRange(turnMarks, cues.length, from) : null;
    if (!range) return e.preventDefault();
    drag = { from, ...range };
    e.dataTransfer!.effectAllowed = 'move';
    e.dataTransfer!.setData('text/plain', String(from));
  }
  function dragOver(e: DragEvent) {
    dropAt = lineOf(e);
    if (dropAt < 0) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  }
  function drop(e: DragEvent) {
    const to = lineOf(e);
    dropAt = -1;
    if (to < 0 || !drag) return;
    e.preventDefault();
    onMove(drag.from, to);
  }
  function headKey(e: KeyboardEvent, from: number, first: boolean) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (first) onPick(0, e.currentTarget as HTMLElement);
    else onRemove(from);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="transcript"
  id="transcript"
  bind:this={box}
  onwheel={userScroll}
  ontouchmove={userScroll}
  onpointerdown={(e) => e.target === e.currentTarget && userScroll()}
  ondragover={dragOver}
  ondrop={drop}
  ondragend={() => ((drag = null), (dropAt = -1))}
>
  {#snippet unknownTag(cue: number)}
    {#if editable}
      <button class="unk-tag" type="button" data-unknown={cue} title="這裡換人了，但不知道是誰：選一位講者" onclick={(e) => (e.stopPropagation(), onPick(cue, e.currentTarget))} onkeydown={(e) => e.stopPropagation()}>選擇講者</button>
    {:else}<span class="unk-tag" data-unknown={cue}>選擇講者</span>{/if}
  {/snippet}
  {#each ts as t (t.from)}
    {@const w = who(t.speaker)}
    {@const sug = suggestedAt.has(t.from)}
    {@const unk = unknownAt.has(t.from)}
    {@const first = editable && t.from === 0}
    {@const removable = editable && t.from > 0 && pointAt.has(t.from)}
    <section class="turn" class:mod={w.role} class:trimmed={t.trimmed} class:suggested={sug} class:unknown={unk} style="--c:{w.color}" id="turn-{t.from}">
      {#if removable}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="turn-head removable"
          class:dragging={drag?.from === t.from}
          data-point={t.from}
          draggable="true"
          role="button"
          tabindex="0"
          title="點一下取消這個換人點（這一段併入前一段）；拖到另一句可以移動換人點"
          onclick={() => onRemove(t.from)}
          onkeydown={(e) => headKey(e, t.from, false)}
          ondragstart={(e) => dragStart(e, t.from)}
        >
          <span class="b">{w.short}</span><strong>{unk ? '未知講者' : w.displayName}</strong>{#if t.trimmed}<span class="trim-tag">略過{skipWhy(cues[t.from])}</span>{/if}{#if unk}{@render unknownTag(t.from)}{:else if sug}<span class="sug-tag">建議</span>{/if}{#if checkAt.has(t.from)}<span class="check-tag" title="前一輪也是候選人：可能少了主持人的一輪，或講者標錯">請檢查</span>{/if}<span class="tp-x">取消換人點</span><span class="span">{fmtTime(cues[t.from].start)}–{fmtTime(cues[t.to].end)}</span>
        </div>
      {:else if first}
        <div class="turn-head removable" data-first="1" role="button" tabindex="0" title="點一下選擇一開始的發言者" onclick={(e) => onPick(0, e.currentTarget)} onkeydown={(e) => headKey(e, 0, true)}>
          <span class="b">{w.short}</span><strong>{unk ? '未知講者' : w.displayName}</strong>{#if t.trimmed}<span class="trim-tag">略過{skipWhy(cues[t.from])}</span>{/if}{#if unk}{@render unknownTag(t.from)}{:else if sug}<span class="sug-tag">建議</span>{/if}<span class="tp-x">選擇一開始的發言者</span><span class="span">{fmtTime(cues[t.from].start)}–{fmtTime(cues[t.to].end)}</span>
        </div>
      {:else}
        <div class="turn-head">
          <span class="b">{w.short}</span><strong>{unk ? '未知講者' : w.displayName}</strong>{#if t.trimmed}<span class="trim-tag">略過{skipWhy(cues[t.from])}</span>{/if}{#if unk}{@render unknownTag(t.from)}{:else if sug}<span class="sug-tag">建議</span>{/if}<span class="span">{fmtTime(cues[t.from].start)}–{fmtTime(cues[t.to].end)}</span>
        </div>
      {/if}
      {#each { length: t.to - t.from + 1 } as _, k (t.from + k)}
        {@const i = t.from + k}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <p class="line" class:current={i === current} class:drop-target={i === dropAt} class:focused={i === focusAt} data-i={i} tabindex="-1" onclick={(e) => clickLine(e, i)}>
          <button class="ts" type="button" data-seek={cues[i].start}>{fmtTime(cues[i].start)}</button><span class="txt" title={editable ? '點一下：從這一句開始換人' : undefined}>{cues[i].text}</span>
        </p>
      {/each}
    </section>
  {/each}
</div>
