<script lang="ts">
  import type { AnalysisView } from '../../../shared/utils/analysis-view.ts';
  import RepliedUnits from '../../../shared/components/RepliedUnits.svelte';
  import TrackGraph from '../../../shared/components/TrackGraph.svelte';

  // 第 4 步的「討論點」分頁：左邊是全部討論線的清單，右邊是選了的那一條：標題，和它的圖（TrackGraph）：
  // 一個方塊是一個單位（講者、時間、全文），一條線是一個回應；點一條線，被回應的那幾句在上面的方塊裡標出來。
  // 點了圖上的一個方塊或一條線，左邊那一欄換成「回應的是」：它回應的單位（全文，被回應的那幾句標出來，放不下就在這一欄裡捲）；取消選擇就換回清單。
  // 這個分頁是唯讀的（線、討論線、標題都不能改）。資料在 analysis；時間按鈕只回報 onSeek，
  // 有 onRedo 才顯示「只重做交鋒分析」（busy 時不能按）
  let {
    analysis,
    onSeek,
    onRedo,
    busy = false,
  }: { analysis: AnalysisView; onSeek: (t: number) => void; onRedo?: () => void; busy?: boolean } = $props();
  let picked = $state('');
  // 從別條線的「回頭提」按鈕跳過來時，要標出來的單位
  let focus = $state<string | null>(null);
  // 換討論點時，圖的開頭如果已經捲出畫面上面：捲回這個討論點的開頭
  let detail = $state<HTMLElement | null>(null);
  const pick = (id: string) => {
    picked = id;
    focus = null;
    requestAnimationFrame(
      () =>
        detail &&
        window.scrollY > 0 &&
        detail.getBoundingClientRect().top < 60 &&
        detail.scrollIntoView({ block: 'start' }),
    );
  };

  let byId = $derived(analysis.byId);
  let chains = $derived(analysis.points ?? []);
  let titleOf = $derived(new Map(chains.map((c) => [c.id, c.title])));
  let current = $derived(chains.some((c) => c.id === picked) ? picked : (chains[0]?.id ?? ''));
  let at = $derived(chains.findIndex((c) => c.id === current));
  let chain = $derived(at >= 0 ? chains[at] : null);

  // 「回應的是」：圖告訴這裡選了的方塊（或線）回應哪些單位；清單藏起來（不拿掉，捲到哪裡才會留著）
  let replied = $state<{ id: string; spans: [number, number][] }[]>([]);
  let shownReplied = $derived(replied.filter((r) => byId.has(r.id)));
  // 窄的視窗（清單在圖的上面）不換
  const setReplied = (list: typeof replied) =>
    (replied = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches ? [] : list);
  let column = $state<HTMLElement | null>(null);
</script>

<section class="sec pt-sec" id="points-section" aria-labelledby="h-points">
  <h2 id="h-points">討論點</h2>
  {#if !analysis.points}
    <div class="notice" id="points-none">
      <p>這份分析還沒有整理討論點。按「只重做交鋒分析」就會整理（分類和你的修正都會留著）。</p>
      {#if onRedo}<button class="btn small" type="button" id="points-redo" disabled={busy} onclick={onRedo}>只重做交鋒分析</button>{/if}
    </div>
  {:else}
    <p class="pt-hint" id="points-hint">每個討論點是一件被爭論的事：誰提出來、對方怎麼回、後來怎麼追問。一個方塊是一段話，一條線是一個回應；點一條線或一個方塊，被回應的那幾句會標出來。</p>
    {#if !chains.length}
      <p class="pt-empty" id="points-empty">這場沒有找到交鋒（沒有人提問或攻擊對方而得到回應）。</p>
    {:else}
      <div class="pt">
        <nav class="pt-list" aria-label="全部討論點" bind:this={column}>
          <RepliedUnits replied={shownReplied} {byId} who={analysis.who} {column} />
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
              <TrackGraph {chain} {byId} who={analysis.who} {onSeek} onReplied={setReplied} refTitle={(id) => titleOf.get(id) ?? ''} onJump={(point, unit) => ((picked = point), (focus = unit))} {focus} />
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
