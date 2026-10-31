<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../client/app.svelte.ts';

  // 一筆已經存好的分析，第 1 步的「候選人」卡片：和新分析頁一樣的列（號次圓圈、姓名、號次、刪除），加入候選人、再找一次、主持人。
  // 改動和發言者分段的候選人晶片是同一份資料、同一種儲存（有分析時先確認）；範例資料的候選人不能改
  let editable = $derived(app.canEditSpeakers);
  let draft = $state<{ name: string; number: string | number } | null>(null);
  let draftName = $state<HTMLInputElement>();

  const numberOf = (v: string | number | null | undefined) => {
    const n = Number(v);
    return v !== '' && v != null && Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
  };
  // 姓名或號次改好（離開欄位或按 Enter）就存；姓名清空就還原
  function commit(id: string, e: Event) {
    const row = (e.currentTarget as HTMLElement).closest('.pre-row') as HTMLElement;
    const name = (row.querySelector('.pre-name') as HTMLInputElement).value.trim().slice(0, 40);
    const number = numberOf((row.querySelector('.pre-num') as HTMLInputElement).value);
    const c = app.candidates.find((x) => x.id === id);
    if (!c) return;
    if (!name) {
      (row.querySelector('.pre-name') as HTMLInputElement).value = c.name;
      return;
    }
    if (name !== c.name || number !== (c.number ?? null)) app.saveCandidate(id, name, number);
  }
  async function add() {
    draft = { name: '', number: '' };
    await tick();
    draftName?.focus();
  }
  function commitDraft() {
    if (!draft) return;
    const name = draft.name.trim().slice(0, 40);
    if (!name) return;
    const number = numberOf(draft.number);
    draft = null;
    app.saveCandidate(null, name, number);
  }
</script>

<section class="card" aria-labelledby="h-cands" id="saved-candidates">
  <div class="card-head">
    <h2 id="h-cands">候選人</h2>
    <div class="row">
      <span class="status" class:error={app.saveError} id="cand-save-status" role="status">{app.saveStatus}</span>
      {#if editable}<button class="btn small" id="rediscover" type="button" disabled={app.rediscovering} onclick={() => app.rediscover()}>再找一次</button>{/if}
    </div>
  </div>
  <div class="pre-cands" id="cand-rows">
    <div class="pre-rows">
      {#each app.cands as c (c.id)}
        <div class="pre-row" data-cand={c.id}>
          <span class="cbadge" style="--c:{c.color}">{c.short}</span>
          <input class="pre-name" type="text" maxlength="40" aria-label="姓名" value={c.name} disabled={!editable} autocomplete="off" onchange={(e) => commit(c.id, e)} />
          <input class="pre-num" type="number" min="1" max="99" aria-label="號次" placeholder="號次" value={c.number ?? ''} disabled={!editable} onchange={(e) => commit(c.id, e)} />
          {#if editable}
            <button class="round" type="button" data-del={c.id} aria-label="刪除這位候選人" onclick={() => app.deleteCandidate(c.id)}>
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
    {#if editable && !draft && app.candidates.length < 12}
      <button class="btn dashed" id="add-candidate" type="button" style="align-self: flex-start" onclick={add}>加入候選人</button>
    {/if}
    <p class="pre-mod">主持人：<strong>{app.moderator || '—'}</strong></p>
  </div>
</section>
