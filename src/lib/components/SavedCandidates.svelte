<script lang="ts">
  import { tick } from 'svelte';
  import { getApp } from '#lib/client/context.ts';
  import { RowDrag } from '#lib/client/rowdrag.svelte.ts';
  import { nextNumber, validNumber } from '#lib/shared/candidates.ts';
  const app = getApp();

  // 一筆已經存好的分析，第 1 步的「候選人」卡片：和新分析頁一樣的列（號次圓圈、姓名、號次、刪除），加入候選人、再找一次。
  // 轉錄做完就能改（和講者與段落是同一份資料、同一種儲存，有分析時先確認）；轉錄進行中和範例資料只能看，欄位停用、沒有任何控制項
  let editable = $derived(app.assignment.canEdit);
  let draft = $state<{ name: string; number: string | number } | null>(null);
  let draftName = $state<HTMLInputElement>();

  // 姓名或號次改好（離開欄位或按 Enter）就存；姓名清空就還原
  function commit(id: string, e: Event) {
    const row = (e.currentTarget as HTMLElement).closest('.pre-row') as HTMLElement;
    const name = (row.querySelector('.pre-name') as HTMLInputElement).value.trim().slice(0, 40);
    const number = validNumber((row.querySelector('.pre-num') as HTMLInputElement).value);
    const c = app.assignment.candidates.find((x) => x.id === id);
    if (!c) return;
    if (!name) {
      (row.querySelector('.pre-name') as HTMLInputElement).value = c.name;
      return;
    }
    if (name !== c.name || number !== (c.number ?? null)) app.assignment.saveCandidate(id, name, number);
  }
  const drag = new RowDrag((from, to) => app.assignment.moveCandidate(from, to));
  async function add() {
    draft = { name: '', number: nextNumber(app.assignment.candidates.map((c) => c.number)) ?? '' };
    await tick();
    draftName?.focus();
  }
  function commitDraft() {
    if (!draft) return;
    const name = draft.name.trim().slice(0, 40);
    if (!name) return;
    const number = validNumber(draft.number);
    draft = null;
    app.assignment.saveCandidate(null, name, number);
  }
  $effect(() => {
    if (!editable) draft = null;
  });
</script>

<section class="card" aria-labelledby="h-cands" id="saved-candidates">
  <div class="card-head">
    <h2 id="h-cands">候選人</h2>
    <div class="row">
      <span class="status" class:error={app.assignment.saveError} id="cand-save-status" role="status">{app.assignment.saveStatus}</span>
      {#if editable}<button class="btn small" id="rediscover" type="button" disabled={app.assignment.rediscovering} onclick={() => app.assignment.rediscover()}>再找一次</button>{/if}
    </div>
  </div>
  <div class="pre-cands" id="cand-rows">
    <div class="pre-rows">
      {#each app.cands as c, i (c.id)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="pre-row" class:dragging={drag.from === i} class:drop-here={drag.over === i && drag.from !== i} data-cand={c.id} ondragenter={(e) => editable && drag.enter(e, i)} ondragover={(e) => editable && drag.enter(e, i)} ondrop={(e) => editable && drag.drop(e, i)}>
          {#if editable}
            <span
              class="cbadge grip"
              style="--c:{c.color}"
              role="button"
              tabindex="0"
              draggable="true"
              aria-label="第 {i + 1} 位，拖曳或按上下鍵可以調整順序"
              title="拖曳可以調整順序"
              ondragstart={(e) => drag.start(e, i)}
              ondragend={drag.end}
              onkeydown={(e) => drag.key(e, i, app.cands.length)}>{c.short}</span
            >
          {:else}
            <span class="cbadge" style="--c:{c.color}">{c.short}</span>
          {/if}
          <input class="pre-name" type="text" maxlength="40" aria-label="姓名" value={c.name} disabled={!editable} autocomplete="off" onchange={(e) => commit(c.id, e)} />
          <input class="pre-num" type="number" min="1" max="99" aria-label="號次" placeholder="號次" value={c.number ?? ''} disabled={!editable} onchange={(e) => commit(c.id, e)} />
          {#if editable}
            <button class="round" type="button" data-del={c.id} aria-label="刪除這位候選人" onclick={() => app.assignment.deleteCandidate(c.id)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" /></svg>
            </button>
          {/if}
        </div>
      {/each}
      {#if draft}
        <div class="pre-row" id="draft-row">
          <span class="cbadge" style="--c:var(--other)">+</span>
          <input class="pre-name" type="text" maxlength="40" aria-label="新候選人姓名" placeholder="姓名" bind:value={draft.name} bind:this={draftName} autocomplete="off" onchange={commitDraft} onkeydown={(e) => e.key === 'Escape' && (draft = null)} />
          <input class="pre-num" type="number" min="1" max="99" aria-label="新候選人號次" placeholder="號次" bind:value={draft.number} onchange={commitDraft} />
          <button class="round" type="button" aria-label="取消" onclick={() => (draft = null)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" /></svg>
          </button>
        </div>
      {/if}
    </div>
    {#if editable && !draft && app.assignment.candidates.length < 12}
      <button class="btn dashed" id="add-candidate" type="button" style="align-self: flex-start" onclick={add}>加入候選人</button>
    {/if}
  </div>
</section>
