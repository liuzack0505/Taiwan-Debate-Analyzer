<script lang="ts">
  import { tick } from 'svelte';
  import type { RunSummary } from '#lib/client/catalog.svelte.ts';
  import { getApp } from '#lib/client/context.ts';
  import { RUN_DRAG, COLLECTION_NAME_MAX, UNSORTED, type Group } from '#lib/shared/collections.ts';
  const app = getApp();

  // 首頁左邊的分區清單：點一下看那一區；把分析卡片拖到分區名字上就移過去；拖分區名字改順序；
  // 雙擊名字改名、✕ 刪除（先在這一列問一次，分析回到未歸類）、「＋ 新增分區」。未歸類一定在最後，不能改名、不能刪、不能拖
  let { groups, selected }: { groups: Group<RunSummary>[]; selected: string } = $props();

  const COLLECTION_DRAG = 'application/x-debate-collection';

  let error = $state('');
  let busy = $state(false);
  let editing = $state<string | null>(null); // 正在改名的分區
  let adding = $state(false);
  let draft = $state('');
  let asking = $state<string | null>(null); // 正在問要不要刪的分區
  let dragging = $state<string | null>(null); // 正在拖的分區
  let over = $state<{ id: string; where: 'run' | 'before' | 'after' } | null>(null);
  let input = $state<HTMLInputElement>();

  async function run(fn: () => Promise<unknown>): Promise<boolean> {
    busy = true;
    error = '';
    try {
      await fn();
      return true;
    } catch (e) {
      error = (e as Error).message;
      return false;
    } finally {
      busy = false;
    }
  }

  async function startAdd() {
    adding = true;
    editing = null;
    draft = '';
    error = '';
    await tick();
    input?.focus();
  }
  async function startRename(g: Group<RunSummary>) {
    if (g.id === UNSORTED) return;
    editing = g.id;
    adding = false;
    draft = g.name;
    error = '';
    await tick();
    input?.select();
  }
  function stopEdit() {
    editing = null;
    adding = false;
  }
  async function save() {
    if (busy) return;
    if (adding) {
      const ok = await run(async () => {
        const s = await app.catalog.createCollection(draft);
        app.catalog.pickCollection(s.id);
      });
      if (ok) stopEdit();
    } else if (editing) {
      const id = editing;
      const same = groups.find((g) => g.id === id)?.name === draft.trim();
      if (same || (await run(() => app.catalog.renameCollection(id, draft)))) stopEdit();
    }
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    } else if (e.key === 'Escape') {
      error = '';
      stopEdit();
    }
  }
  async function remove(id: string) {
    if (await run(() => app.catalog.deleteCollection(id))) asking = null;
  }

  // ---------- 拖放 ----------
  const has = (e: DragEvent, type: string) => Boolean(e.dataTransfer?.types.includes(type));
  function collectionStart(e: DragEvent, id: string) {
    if (!e.dataTransfer) return;
    e.dataTransfer.setData(COLLECTION_DRAG, id);
    e.dataTransfer.effectAllowed = 'move';
    dragging = id;
  }
  function dragOver(e: DragEvent, id: string) {
    if (has(e, RUN_DRAG)) {
      e.preventDefault();
      over = { id, where: 'run' };
    } else if (has(e, COLLECTION_DRAG) && dragging && dragging !== id) {
      e.preventDefault();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      over = { id, where: id === UNSORTED || e.clientY > r.top + r.height / 2 ? 'after' : 'before' };
    } else return;
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  }
  function dragLeave(e: DragEvent, id: string) {
    if (over?.id === id && !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) over = null;
  }
  async function drop(e: DragEvent, id: string) {
    e.preventDefault();
    const where = over?.where;
    over = null;
    const runId = e.dataTransfer?.getData(RUN_DRAG);
    if (runId) {
      await run(() => app.catalog.moveRun(runId, id === UNSORTED ? null : id));
      return;
    }
    const moved = e.dataTransfer?.getData(COLLECTION_DRAG);
    dragging = null;
    if (!moved || moved === id) return;
    const ids = app.catalog.collections.map((s) => s.id).filter((x) => x !== moved);
    const at = id === UNSORTED ? ids.length : ids.indexOf(id) + (where === 'after' ? 1 : 0);
    ids.splice(at, 0, moved);
    if (ids.join() !== app.catalog.collections.map((s) => s.id).join()) await run(() => app.catalog.orderCollections(ids));
  }
</script>

<nav class="coll-nav" id="collections" aria-label="分區">
  <h2 class="coll-title">分析紀錄</h2>
  <ul class="coll-list">
    {#each groups as g (g.id)}
      {@const fixed = g.id === UNSORTED}
      <li
        class="coll"
        class:on={g.id === selected}
        class:drop={over?.id === g.id && over.where === 'run'}
        class:drop-before={over?.id === g.id && over.where === 'before'}
        class:drop-after={over?.id === g.id && over.where === 'after'}
        class:moving={dragging === g.id}
        data-collection={g.id}
        draggable={!fixed && editing !== g.id && asking !== g.id ? 'true' : undefined}
        ondragstart={(e) => !fixed && collectionStart(e, g.id)}
        ondragend={() => ((dragging = null), (over = null))}
        ondragover={(e) => dragOver(e, g.id)}
        ondragleave={(e) => dragLeave(e, g.id)}
        ondrop={(e) => drop(e, g.id)}
      >
        {#if editing === g.id}
          <input class="coll-input" data-rename={g.id} aria-label="分區的名字" maxlength={COLLECTION_NAME_MAX + 10} bind:this={input} bind:value={draft} onkeydown={onKey} onblur={() => !busy && stopEdit()} disabled={busy} />
        {:else}
          <button type="button" class="coll-pick" aria-current={g.id === selected ? 'true' : undefined} title={fixed ? '' : '雙擊改名，拖動改順序'} onclick={() => app.catalog.pickCollection(g.id)} ondblclick={() => startRename(g)}>
            <span class="coll-name">{g.name}</span><span class="coll-n">{g.items.length}</span>
          </button>
          {#if !fixed && asking !== g.id}
            <button type="button" class="coll-del" data-delete-collection={g.id} aria-label="刪除分區「{g.name}」" title="刪除分區" onclick={() => ((asking = g.id), (error = ''))}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
            </button>
          {/if}
        {/if}
        {#if asking === g.id}
          <div class="coll-ask" role="alertdialog" aria-label="刪除分區">
            <p>刪除「{g.name}」？{#if g.items.length}{g.items.length} 筆分析會移到未歸類。{/if}</p>
            <div class="coll-ask-btns">
              <button class="btn small danger" type="button" data-delete-collection-ok disabled={busy} onclick={() => remove(g.id)}>刪除</button>
              <button class="btn small" type="button" disabled={busy} onclick={() => (asking = null)}>取消</button>
            </div>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  {#if adding}
    <input class="coll-input" id="collection-new" aria-label="新分區的名字" placeholder="分區的名字" maxlength={COLLECTION_NAME_MAX + 10} bind:this={input} bind:value={draft} onkeydown={onKey} onblur={() => !busy && stopEdit()} disabled={busy} />
  {:else}
    <button type="button" class="coll-add" id="collection-add" onclick={startAdd}>＋ 新增分區</button>
  {/if}
  {#if error}<p class="coll-err" role="alert" id="collection-error">{error}</p>{/if}
</nav>

<style>
  .coll-nav { position: sticky; top: 24px; display: flex; flex-direction: column; gap: 10px; }
  .coll-title { margin: 0 0 6px; font-size: var(--fs-xl); }
  .coll-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .coll { position: relative; border-radius: 10px; }
  .coll.on { background: var(--surface); box-shadow: var(--shadow-s); }
  .coll.drop { outline: 2px dashed var(--accent); outline-offset: -2px; }
  .coll.drop-before::before, .coll.drop-after::after { content: ''; position: absolute; left: 6px; right: 6px; height: 2px; border-radius: 2px; background: var(--accent); }
  .coll.drop-before::before { top: -2px; }
  .coll.drop-after::after { bottom: -2px; }
  .coll.moving { opacity: 0.5; }
  .coll-pick { width: 100%; display: flex; align-items: center; gap: 8px; padding: 10px 36px 10px 12px; border: 0; border-radius: 10px; background: none; color: var(--ink); font: inherit; font-size: var(--fs-body); text-align: left; cursor: pointer; }
  .coll-pick:hover { background: color-mix(in srgb, var(--surface) 70%, transparent); }
  .coll.on .coll-pick { font-weight: 600; }
  .coll-name { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .coll-n { flex: none; font-size: var(--fs-s); color: var(--muted); font-variant-numeric: tabular-nums; }
  .coll-del { position: absolute; top: 50%; right: 6px; transform: translateY(-50%); width: 26px; height: 26px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--muted); cursor: pointer; opacity: 0; }
  .coll:hover .coll-del, .coll-del:focus-visible { opacity: 1; }
  .coll-del:hover { color: var(--attack); }
  .coll-ask { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px 12px; font-size: var(--fs-s); }
  .coll-ask p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
  .coll-ask-btns { display: flex; gap: 8px; }
  .btn.danger { background: var(--attack); color: #fff; }
  .coll-input { width: 100%; box-sizing: border-box; padding: 9px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font: inherit; font-size: var(--fs-body); }
  .coll-add { align-self: flex-start; padding: 8px 12px; border: 0; border-radius: 10px; background: none; color: var(--muted); font: inherit; font-size: var(--fs-m); cursor: pointer; }
  .coll-add:hover { color: var(--ink); }
  .coll-err { margin: 0; font-size: var(--fs-s); color: var(--attack); }
</style>
