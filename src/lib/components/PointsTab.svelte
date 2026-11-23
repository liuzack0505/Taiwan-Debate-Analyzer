<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { nearSpans, shareHeights } from '../shared/explore.ts';
  import { fmtTime } from '../shared/segment.ts';
  import TrackGraph from './TrackGraph.svelte';

  // 第 4 步的「討論點」分頁：左邊是全部討論線的清單，右邊是選了的那一條：標題，和它的圖（TrackGraph）：
  // 一個方塊是一個單位（講者、時間、全文），一條線是一個回應；滑鼠移到線上，被回應的那幾句在上面的方塊裡標出來。
  // 滑鼠指著圖上的一個方塊或一條線時，左邊那一欄暫時換成「回應的是」：它回應的單位（被回應的那幾句和前後各一句）；一離開就換回清單。
  // 這個分頁是唯讀的（線、討論線、標題都不能改）。資料在 app
  let picked = $state('');
  // 從別條線的「回頭提」按鈕跳過來時，要標出來的單位
  let focus = $state<string | null>(null);
  // 換討論點時，圖的開頭如果已經捲出畫面上面：捲回這個討論點的開頭
  let detail = $state<HTMLElement | null>(null);
  const pick = (id: string) => {
    picked = id;
    focus = null;
    requestAnimationFrame(() => detail && window.scrollY > 0 && detail.getBoundingClientRect().top < 60 && detail.scrollIntoView({ block: 'start' }));
  };
  let titleOf = $derived(new Map(app.pointChains.map((c) => [c.id, c.title])));

  let byId = $derived(new Map(app.sentences.map((s) => [s.id, s])));
  let chains = $derived(app.pointChains);
  let current = $derived(chains.some((c) => c.id === picked) ? picked : (chains[0]?.id ?? ''));
  let at = $derived(chains.findIndex((c) => c.id === current));
  let chain = $derived(at >= 0 ? chains[at] : null);

  // 「回應的是」：圖告訴這裡指著的方塊（或線）回應哪些單位；清單藏起來（不拿掉，捲到哪裡才會留著）
  let replied = $state<{ id: string; spans: [number, number][] }[]>([]);
  let shownReplied = $derived(replied.flatMap((r) => (byId.get(r.id) ? [{ ...r, unit: byId.get(r.id)!, segs: nearSpans(byId.get(r.id)!.text, r.spans) }] : [])));
  // 窄的視窗（清單在圖的上面）不換
  const setReplied = (list: typeof replied) => (replied = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches ? [] : list);
  const nameOf = (id: string) => {
    const w = app.who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
  // 這一欄的高度放不下時：每個單位分到的高度（shareHeights），文字只留放得下的行數（結尾是「…」）。沒有捲軸
  let column = $state<HTMLElement | null>(null);
  let clamps = $state<(number | null)[]>([]);
  $effect(() => {
    void shownReplied;
    const box = column?.querySelector<HTMLElement>('#replied-units');
    if (!box) return void (clamps = []);
    const units = [...box.querySelectorAll<HTMLElement>('.ru')];
    const texts = units.map((u) => u.querySelector<HTMLElement>('.ru-text')!);
    const line = texts.map((t) => parseFloat(getComputedStyle(t).lineHeight) || 0);
    const head = units.map((u, i) => u.offsetHeight - texts[i].clientHeight);
    const natural = units.map((_, i) => head[i] + texts[i].scrollHeight);
    // 這一欄的高度（固定的），扣掉留白、標題和間距，剩下的給單位分
    const gap = parseFloat(getComputedStyle(box).rowGap) || 0;
    const over = 16 + 14 + (box.querySelector<HTMLElement>('.ru-h')?.offsetHeight ?? 0) + gap * units.length;
    const got = shareHeights(natural, (column!.clientHeight || window.innerHeight) - over);
    clamps = got.map((h, i) => (h < natural[i] && line[i] ? Math.max(1, Math.floor((h - head[i]) / line[i])) : null));
  });
</script>

<section class="sec pt-sec" id="points-section" aria-labelledby="h-points">
  <h2 id="h-points">討論點</h2>
  {#if !app.points}
    <div class="notice" id="points-none">
      <p>這份分析還沒有整理討論點。按「只重做交鋒分析」就會整理（分類和你的修正都會留著）。</p>
      <button class="btn small" type="button" id="points-redo" disabled={app.analyzing} onclick={() => app.startAnalysis('exchanges')}>只重做交鋒分析</button>
    </div>
  {:else}
    <p class="pt-hint" id="points-hint">每個討論點是一件被爭論的事：誰提出來、對方怎麼回、後來怎麼追問。一個方塊是一段話，一條線是一個回應；把滑鼠移到線上，被回應的那幾句會標出來。</p>
    {#if !chains.length}
      <p class="pt-empty" id="points-empty">這場沒有找到交鋒（沒有人提問或攻擊對方而得到回應）。</p>
    {:else}
      <div class="pt">
        <nav class="pt-list" class:replied={shownReplied.length > 0} aria-label="全部討論點" bind:this={column}>
          {#if shownReplied.length}
            <div class="ru-box" id="replied-units" aria-live="off">
              <p class="ru-h">回應的是</p>
              {#each shownReplied as r, k (r.id)}
                <div class="ru" data-replied-unit={r.id}>
                  <p class="ru-who"><span class="dot" style="--c:{app.who(r.unit.speaker).color}"></span><span class="name">{nameOf(r.unit.speaker)}</span><span class="t">{fmtTime(r.unit.start)}</span></p>
                  <p class="ru-text" class:cut={clamps[k] != null} style={clamps[k] != null ? `-webkit-line-clamp:${clamps[k]}; line-clamp:${clamps[k]}` : undefined}>{#each r.segs as seg, n (n)}{#if seg.on}<mark>{seg.text}</mark>{:else if seg.gap}<span class="gap">…</span>{:else}{seg.text}{/if}{/each}</p>
                </div>
              {/each}
            </div>
          {/if}
          <ol id="point-list" hidden={shownReplied.length > 0}>
            {#each chains as p, i (p.id)}
              <li>
                <button type="button" class="pl-row" data-point-row={p.id} aria-current={current === p.id ? 'true' : undefined} aria-label="第 {i + 1} 個討論點：{p.title}，{p.ids.length} 段" onclick={() => pick(p.id)}>
                  <span class="n">{i + 1}</span>
                  <span class="tx">{p.title}</span>
                  <span class="size">{p.ids.length} 段</span>
                </button>
              </li>
            {/each}
          </ol>
        </nav>

        <div class="pt-detail" id="point-detail" data-point={current} bind:this={detail}>
          {#if chain}
            <div class="pt-head">
              <span class="num" aria-hidden="true">{at + 1}</span>
              <h3 class="pt-title" id="point-title">{chain.title}</h3>
              <span class="size">{chain.ids.length} 段</span>
            </div>
            {#key chain.id}
              <TrackGraph {chain} {byId} who={app.who} onSeek={(t) => app.seek(t)} onReplied={setReplied} refTitle={(id) => titleOf.get(id) ?? ''} onJump={(point, unit) => ((picked = point), (focus = unit))} {focus} />
            {/key}
          {/if}
        </div>
      </div>
    {/if}
  {/if}
</section>

<style>
  .pt-hint { margin: 14px 0 0; color: var(--muted); font-size: var(--fs-m); }
  .pt { margin-top: 20px; display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 16px; align-items: start; }
  /* 這一欄的高度固定（視窗扣掉頁首）：換成「回應的是」再換回來，高度都不變 */
  .pt-list { position: sticky; top: 68px; box-sizing: border-box; height: calc(100vh - 84px); overflow-y: auto; padding: 8px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .pt-list ol { list-style: none; margin: 0; padding: 0; }
  /* 「回應的是」：這一欄暫時不捲；清單藏著（留著它捲到的位置） */
  .pt-list.replied { overflow: hidden; }
  .ru-box { display: flex; flex-direction: column; gap: 10px; padding: 6px 8px 8px; }
  .ru-h { margin: 0; color: var(--muted); font-size: var(--fs-2xs); font-weight: 600; }
  .ru { min-height: 0; padding-top: 8px; border-top: 1px solid var(--line); }
  .ru-who { margin: 0 0 4px; display: flex; align-items: center; gap: 6px; font-size: var(--fs-xs); }
  .ru-who .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--c); }
  .ru-who .name { font-weight: 600; }
  .ru-who .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .ru-text { margin: 0; font-size: var(--fs-s); line-height: 1.7; overflow-wrap: anywhere; }
  .ru-text.cut { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
  .ru-text .gap { color: var(--muted); }
  .ru-text mark { padding: 2px 0; border-radius: 3px; background: color-mix(in srgb, var(--accent) 32%, transparent); color: inherit; }
  .pl-row { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border: 0; border-radius: 12px; background: transparent; color: var(--ink); font-size: var(--fs-s); text-align: left; cursor: pointer; }
  .pl-row:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .pl-row[aria-current='true'] { background: var(--accent-tint); font-weight: 600; }
  .pl-row .n { flex: none; min-width: 20px; color: var(--muted); font-size: var(--fs-xs); font-weight: 400; text-align: right; font-variant-numeric: tabular-nums; }
  .pl-row .tx { flex: 1 1 auto; min-width: 0; }
  .size { flex: none; color: var(--muted); font-size: var(--fs-xs); font-weight: 400; white-space: nowrap; }

  .pt-detail { min-width: 0; scroll-margin-top: 68px; padding: 16px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .pt-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pt-head .num { flex: none; min-width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--accent-tint); font-size: var(--fs-xs); font-weight: 600; font-variant-numeric: tabular-nums; }
  .pt-title { flex: 1 1 200px; min-width: 0; margin: 0; font-size: 20px; font-weight: 600; }
  .pt-empty { margin: 16px 0 0; color: var(--muted); font-size: var(--fs-m); }
  @media (max-width: 760px) {
    .pt { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .pt-list { position: static; height: auto; max-height: 260px; }
  }
</style>
