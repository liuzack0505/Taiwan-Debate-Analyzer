<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { chainRows, chainTree, movedOutOf, preview, type ChainVerdict } from '../shared/explore.ts';
  import { ANSWERED_OPTIONS } from '../shared/label-edits.ts';
  import { CHAIN_ROLE_LABELS, VERDICT_ICONS } from '../shared/labels.ts';
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence } from '../shared/types.ts';
  import PointPicker from './PointPicker.svelte';
  import VerdictChip from './VerdictChip.svelte';
  import VerdictLegend from './VerdictLegend.svelte';

  // 第 4 步的「討論點」分頁：左邊是全部討論點的清單（最後一列是不在任何討論點的單位），右邊是選了的那一個：
  // 標題可以改；單位排成樹（每個單位縮排在它回應的單位下面，上層不在這個討論點的在最上層），每一列有角色、講者、時間、全文。
  // 每一列一個控制項「討論點 N」：勾選這個單位屬於哪些討論點（可以好幾個，也可以都不勾）。
  // 連錯的回應按「這不是回應」；回答判斷是選單。改過的標「已修改」，可以復原。資料和修正都在 app
  const NONE = 'none';
  const PAGE = 30;
  let picked = $state('');
  let extra = $state(0);
  let undo = $state<{ id: string; text: string; before: string[]; out: boolean } | null>(null);
  let undoBtn = $state<HTMLButtonElement | null>(null);

  let byId = $derived(new Map(app.sentences.map((s) => [s.id, s])));
  let points = $derived(app.viewPoints);
  let chains = $derived(app.pointChains);
  let rows = $derived(new Map(chains.map((c) => [c.id, chainRows([c], byId, app.judgmentKeys, app.judgmentOf)[0]])));
  // 不在任何討論點的單位：候選人的單位（主持人和媒體的單位不列）
  let loose = $derived(app.sentences.filter((s) => app.labels.has(s.id) && !app.unitPoints.get(s.id)?.length));
  let current = $derived(picked === NONE || points.some((p) => p.id === picked) ? picked : (points[0]?.id ?? NONE));
  let at = $derived(points.findIndex((p) => p.id === current));
  let chain = $derived(at >= 0 ? chains[at] : null);
  let tree = $derived(
    chain ? chainTree(chain, byId, { isQuestion: app.exchanges.isQ, linkKind: app.linkKind, edited: (id) => app.edits.get(id)?.repliesTo !== undefined, judgmentKeys: app.judgmentKeys, judgmentOf: app.judgmentOf }) : [],
  );
  let moved = $derived(chain ? movedOutOf(app.points?.find((p) => p.id === chain.id)?.units ?? [], chain.ids, app.sentences) : []);
  let anyVerdict = $derived([...rows.values()].some((r) => r?.verdicts.length));
  let modelTitle = $derived(app.points?.find((p) => p.id === current)?.title ?? '');
  let titleEdited = $derived(app.edits.get(current)?.title !== undefined);

  const nameOf = (id: string) => {
    const w = app.who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
  const counts = (vs: ChainVerdict[]) => ANSWERED_OPTIONS.map((a) => [a, vs.filter((v) => v.answered === a).length] as const).filter(([, n]) => n > 0);
  const summaryLabel = (vs: ChainVerdict[]) => counts(vs).map(([a, n]) => `${app.L('answered', a)} ${n}`).join('、');
  const pointsEdited = (id: string) => app.edits.get(id)?.points !== undefined;

  function pick(id: string) {
    picked = id;
    extra = 0;
    undo = null;
  }
  // 勾選改了：存起來。這個單位因此離開現在看的這一頁（移出這個討論點，或從「不在討論點」放進一個討論點），那一列會不見：留一則可以復原的提示
  function change(u: Sentence, ids: string[]) {
    const before = app.unitPoints.get(u.id) ?? [];
    app.setPoints(u.id, ids);
    const gone = current === NONE ? ids.length > 0 : !ids.includes(current);
    undo = gone ? { id: u.id, text: u.text, before, out: current !== NONE } : null;
  }
  function undoChange() {
    if (!undo) return;
    app.setPoints(undo.id, undo.before);
    undo = null;
  }
  $effect(() => {
    if (undo?.id && undoBtn) undoBtn.focus();
  });
</script>

{#snippet summary(vs: ChainVerdict[])}
  <span class="vd-sum" aria-label="回答判斷：{summaryLabel(vs)}">
    {#each counts(vs) as [a, n] (a)}<span class="vd-n" aria-hidden="true"><i class="vd-ico" data-answered={a}>{VERDICT_ICONS[a]}</i>{n}</span>{/each}
  </span>
{/snippet}

{#snippet unitHead(u: Sentence)}
  <span class="who"><span class="dot" style="--c:{app.who(u.speaker).color}"></span>{nameOf(u.speaker)}</span>
  <button class="ts" type="button" data-seek={u.start} aria-label="從 {fmtTime(u.start)} 播放影片" onclick={() => app.seek(u.start)}>{fmtTime(u.start)}</button>
{/snippet}

<section class="sec pt-sec" id="points-section" aria-labelledby="h-points">
  <h2 id="h-points">討論點</h2>
  {#if !app.points}
    <div class="notice" id="points-none">
      <p>這份分析還沒有整理討論點。按「只重做回應分析」就會整理（分類和你的修正都會留著）。</p>
      <button class="btn small" type="button" id="points-redo" disabled={app.analyzing} onclick={() => app.startAnalysis('replies')}>只重做回應分析</button>
    </div>
  {:else}
    <p class="pt-hint" id="points-hint">每個討論點只談一件事，一個單位可以屬於多個討論點。放錯的單位用右邊的「討論點」勾選或取消。</p>
    {#if anyVerdict}<VerdictLegend L={app.L} />{/if}
    <div class="pt">
      <nav class="pt-list" aria-label="全部討論點">
        <ol id="point-list">
          {#each points as p, i (p.id)}
            {@const r = rows.get(p.id)}
            <li>
              <button type="button" class="pl-row" data-point-row={p.id} aria-current={current === p.id ? 'true' : undefined} aria-label="第 {i + 1} 個討論點：{p.title}，{p.units.length} 段{r?.verdicts.length ? `，${summaryLabel(r.verdicts)}` : ''}" onclick={() => pick(p.id)}>
                <span class="n">{i + 1}</span>
                <span class="tx">{p.title}</span>
                {#if r?.verdicts.length}{@render summary(r.verdicts)}{/if}
                <span class="size">{p.units.length} 段</span>
              </button>
            </li>
          {/each}
          <li class="pl-none">
            <button type="button" class="pl-row" data-point-row={NONE} aria-current={current === NONE ? 'true' : undefined} onclick={() => pick(NONE)}>
              <span class="n">—</span><span class="tx">不在討論點的單位</span><span class="size">{loose.length} 段</span>
            </button>
          </li>
        </ol>
      </nav>

      <div class="pt-detail" id="point-detail" data-point={current}>
        {#if undo}
          <p class="pt-undo" id="point-undo" role="status">
            <span class="msg">已把「{preview(undo.text, 14)}」{undo.out ? '移出這個討論點' : '放進討論點'}。</span>
            <button type="button" class="tool" id="point-undo-btn" bind:this={undoBtn} onclick={undoChange}>復原</button>
          </p>
        {/if}
        {#if chain}
          <div class="pt-head">
            <span class="num" aria-hidden="true">{at + 1}</span>
            {#key chain.id}
              <input class="pt-title" id="point-title" type="text" maxlength="40" aria-label="討論點的標題" value={chain.title} onchange={(e) => { app.setPointTitle(chain.id, e.currentTarget.value); e.currentTarget.value = app.viewPoints.find((p) => p.id === chain.id)?.title ?? ''; }} />
            {/key}
            {#if titleEdited}
              <span class="edit-mark" id="point-title-edited">已修改</span>
              <button type="button" class="tool" id="point-title-restore" aria-label="復原：標題回到模型的「{modelTitle}」" onclick={() => app.setPointTitle(chain.id, modelTitle)}>復原</button>
            {/if}
            <span class="size">{chain.ids.length} 段</span>
          </div>
          {#if !tree.length}<p class="pt-empty">這個討論點的單位都移走了。下面可以復原。</p>{/if}
          <ol class="pt-units" id="point-tree" aria-label="這個討論點的單位：每一句縮排在它回應的那一句下面">
            {#each tree as r (r.id)}
              {@const u = byId.get(r.id)}
              {#if u}
                <li class="pu" data-point-unit={u.id} data-role={r.role} data-depth={r.depth} style="--d:{Math.min(r.depth, 3)}">
                  <div class="pu-head">
                    <span class="role" data-role={r.role} title={r.parent ? `連到上一層的種類：${CHAIN_ROLE_LABELS[r.role]}` : '這個討論點裡沒有回應別的單位'}>{CHAIN_ROLE_LABELS[r.role]}</span>
                    {@render unitHead(u)}
                    <span class="pu-tools">
                      {#if pointsEdited(u.id)}
                        <span class="edit-mark" data-points-edited={u.id}>已修改</span>
                        <button type="button" class="tool" data-points-restore={u.id} aria-label="復原：這個單位的討論點回到模型的" onclick={() => app.restorePoints(u.id)}>復原</button>
                      {/if}
                      <PointPicker unit={u.id} {points} value={app.unitPoints.get(u.id) ?? []} onChange={(ids) => change(u, ids)} />
                    </span>
                  </div>
                  <p class="pu-text">{u.text}</p>
                  {#if r.verdicts.length || r.parent || r.edited}
                    <div class="pu-foot">
                      {#each r.verdicts as v (v.key)}
                        <VerdictChip {v} name={nameOf(v.cand)} L={app.L} onVerdict={(key, answered) => app.setJudgment(key, { answered })} model={app.judgments.get(v.key)?.answered ?? null} changed={app.edits.get(v.key)?.answered !== undefined} />
                      {/each}
                      {#if r.edited}
                        <span class="edit-mark" data-link-edited={u.id}>已修改</span>
                        <button type="button" class="tool" data-restore={u.id} aria-label="復原：這一句回應誰回到模型的答案" onclick={() => app.setEdit(u.id, { repliesTo: app.replies.get(u.id) ?? 'none' })}>復原</button>
                      {/if}
                      {#if r.parent}
                        <button type="button" class="tool unlink" data-unlink={u.id} aria-label="這不是回應：「{preview(u.text, 12)}」不是在回應上一層那一句" onclick={() => app.setEdit(u.id, { repliesTo: 'none' })}>這不是回應</button>
                      {/if}
                    </div>
                  {/if}
                </li>
              {/if}
            {/each}
          </ol>
          {#if moved.length}
            <h3 class="pt-sub" id="point-moved-head">你移出這個討論點的單位</h3>
            <ul class="pt-units" id="point-moved" aria-labelledby="point-moved-head">
              {#each moved as u (u.id)}
                <li class="pu moved" data-moved={u.id}>
                  <div class="pu-head">
                    {@render unitHead(u)}
                    <span class="pu-tools">
                      <span class="edit-mark">已修改</span>
                      <button type="button" class="tool" data-points-restore={u.id} aria-label="復原：把「{preview(u.text, 12)}」的討論點回到模型的" onclick={() => app.restorePoints(u.id)}>復原</button>
                    </span>
                  </div>
                  <p class="pu-text">{u.text}</p>
                </li>
              {/each}
            </ul>
          {/if}
        {:else}
          <div class="pt-head"><h3 class="pt-none-title">不在討論點的單位</h3><span class="size">{loose.length} 段</span></div>
          {#if !loose.length}<p class="pt-empty">候選人的每個單位都在討論點裡。</p>{/if}
          <ul class="pt-units" id="point-loose">
            {#each loose.slice(0, PAGE + extra) as u (u.id)}
              <li class="pu" data-point-unit={u.id}>
                <div class="pu-head">
                  {@render unitHead(u)}
                  <span class="pu-tools">
                    {#if pointsEdited(u.id)}
                      <span class="edit-mark" data-points-edited={u.id}>已修改</span>
                      <button type="button" class="tool" data-points-restore={u.id} aria-label="復原：這個單位的討論點回到模型的" onclick={() => app.restorePoints(u.id)}>復原</button>
                    {/if}
                    <PointPicker unit={u.id} {points} value={[]} onChange={(ids) => change(u, ids)} />
                  </span>
                </div>
                <p class="pu-text">{u.text}</p>
              </li>
            {/each}
          </ul>
          {#if loose.length > PAGE + extra}<div class="pt-more"><button class="btn small" type="button" id="point-loose-more" onclick={() => (extra += PAGE)}>顯示更多</button></div>{/if}
        {/if}
      </div>
    </div>
  {/if}
</section>

<style>
  .pt-hint { margin: 14px 0 0; color: var(--muted); font-size: var(--fs-m); }
  .pt { margin-top: 20px; display: grid; grid-template-columns: minmax(240px, 320px) minmax(0, 1fr); gap: 24px; align-items: start; }
  .pt-list { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow-y: auto; padding: 8px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .pt-list ol { list-style: none; margin: 0; padding: 0; }
  .pl-row { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border: 0; border-radius: 12px; background: transparent; color: var(--ink); font-size: var(--fs-s); text-align: left; cursor: pointer; }
  .pl-row:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .pl-row[aria-current='true'] { background: var(--accent-tint); font-weight: 600; }
  .pl-row .n { flex: none; min-width: 20px; color: var(--muted); font-size: var(--fs-xs); font-weight: 400; text-align: right; font-variant-numeric: tabular-nums; }
  .pl-row .tx { flex: 1 1 auto; min-width: 0; }
  .size { flex: none; color: var(--muted); font-size: var(--fs-xs); font-weight: 400; white-space: nowrap; }
  .pl-none { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
  .vd-sum { flex: none; display: inline-flex; gap: 6px; font-size: var(--fs-2xs); font-weight: 400; font-variant-numeric: tabular-nums; }
  .vd-n { display: inline-flex; align-items: baseline; gap: 2px; }

  .pt-detail { min-width: 0; padding: 20px 24px 24px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .pt-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pt-head .num { flex: none; min-width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--accent-tint); font-size: var(--fs-xs); font-weight: 600; font-variant-numeric: tabular-nums; }
  .pt-title { flex: 1 1 200px; min-width: 0; min-height: 40px; padding: 0 12px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--ink); font: inherit; font-size: 20px; font-weight: 600; }
  .pt-title:hover { border-color: var(--rule); }
  .pt-title:focus { border-color: var(--accent); background: var(--bg, transparent); outline: none; }
  .pt-none-title { flex: 1 1 auto; margin: 0; font-size: 20px; font-weight: 600; }
  .pt-empty { margin: 16px 0 0; color: var(--muted); font-size: var(--fs-m); }
  .pt-units { list-style: none; margin: 12px 0 0; padding: 0; }
  .pu { position: relative; margin-left: calc(var(--d, 0) * 22px); padding: 12px 0; border-top: 1px solid var(--line); }
  .pu:first-child { border-top: 0; }
  .pu[data-depth]:not([data-depth='0'])::before { content: ''; position: absolute; left: -12px; top: 0; bottom: 0; border-left: 2px solid var(--line); }
  .pu-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: var(--fs-s); }
  .pu-head .who { display: inline-flex; align-items: center; gap: 0; font-weight: 600; }
  .pu-head :global(.ts) { width: auto; }
  .pu-tools { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
  .role { flex: none; min-width: 34px; padding: 1px 8px; border-radius: 6px; background: var(--line); color: var(--ink); font-size: var(--fs-2xs); font-weight: 600; text-align: center; }
  .role[data-role='question'] { background: var(--accent-tint); }
  .pu-text { margin: 6px 0 0; font-size: var(--fs-m); line-height: 1.7; }
  .pu-foot { margin-top: 8px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .pu-foot .unlink { margin-left: auto; }
  .tool { min-height: 32px; padding: 0 12px; border: 1px solid var(--rule); border-radius: 999px; background: transparent; color: var(--accent-text, var(--accent)); font-size: var(--fs-xs); cursor: pointer; white-space: nowrap; }
  .tool:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .pt-sub { margin: 24px 0 0; font-size: var(--fs-s); font-weight: 600; color: var(--muted); }
  .moved .pu-text { color: var(--muted); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--muted) 60%, transparent); }
  .pt-undo { position: sticky; top: 12px; z-index: 5; margin: 0 0 12px; padding: 8px 8px 8px 16px; display: flex; align-items: center; gap: 10px; border-radius: 14px; background: var(--accent-tint); font-size: var(--fs-s); }
  .pt-undo .msg { flex: 1 1 auto; min-width: 0; }
  .pt-more { margin-top: 16px; text-align: center; }
  @media (max-width: 760px) {
    .pt { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .pt-list { position: static; max-height: 260px; }
    .pt-detail { padding: 16px; }
    .pu { margin-left: calc(var(--d, 0) * 12px); }
    .pu[data-depth]:not([data-depth='0'])::before { left: -8px; }
    .pu-tools { flex-basis: 100%; margin-left: 0; justify-content: flex-end; }
  }
</style>
