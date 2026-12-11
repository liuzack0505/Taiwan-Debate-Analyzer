<script lang="ts">
  import { goto } from '$app/navigation';
  import { tick } from 'svelte';
  import type { RunSummary } from '../catalog.svelte.ts';
  import { getApp } from '../context.ts';
  import { KIND_LABEL, stepStates, tileStatus } from '../util.ts';
  import { RUN_DRAG } from '#lib/rule/collections.ts';
  const app = getApp();

  // 一次分析的卡片：點了打開；拖到左邊的分區名字上就移到那一區；右上角的刪除按鈕先在卡片裡問一次（不用瀏覽器的對話框），確定了才刪
  let { run }: { run: RunSummary } = $props();

  const when = (t?: string) =>
    t
      ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '';
  let steps = $derived(stepStates(run));
  let status = $derived(tileStatus(steps));
  let title = $derived(
    run.unreadable
      ? `讀不了的紀錄 ${run.id.slice(0, 8)}`
      : run.source?.title || run.source?.url || KIND_LABEL[run.source?.kind] || '分析',
  );
  let thumb = $derived(run.source?.videoId ? `https://i.ytimg.com/vi/${run.source.videoId}/hqdefault.jpg` : '');
  let broken = $state(false); // 縮圖載不進來：改用中性的底圖
  let running = $derived(Object.values(run.stages ?? {}).some((s) => (s as { status?: string })?.status === 'running'));

  let asking = $state(false);
  let busy = $state(false);
  let error = $state('');
  let okBtn = $state<HTMLButtonElement>();
  async function ask() {
    asking = true;
    error = '';
    await tick();
    okBtn?.focus();
  }
  async function confirm() {
    busy = true;
    error = '';
    try {
      await app.catalog.deleteRun(run.id);
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="tile-wrap"
  role="listitem"
  data-tile={run.id}
  draggable={asking ? undefined : 'true'}
  ondragstart={(e) => {
    e.dataTransfer?.setData(RUN_DRAG, run.id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }}
>
  {#if run.unreadable}
    <div class="tile unreadable" data-run={run.id} title={run.error || ''}>
      <span class="tile-pic"></span>
      <span class="tile-body"><span class="tile-title">{title}</span><span class="tile-meta">這筆紀錄讀不了，點了也打不開。</span></span>
    </div>
  {:else}
    <button type="button" class="tile" data-run={run.id} aria-label={title} onclick={() => goto(`/runs/${run.id}`)}>
      <span class="tile-pic">
        {#if thumb && !broken}<img src={thumb} alt="" loading="lazy" onerror={() => (broken = true)} />{/if}
        <span class="play"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M7 4.5l11 6.5-11 6.5z" /></svg></span>
      </span>
      <span class="tile-body">
        <span class="tile-title">{title}</span>
        {#if run.candidates?.length}<span class="tile-meta">{run.candidates.join('、')}</span>{/if}
        <span class="tile-steps" aria-hidden="true">
          {#each steps as st (st.id)}<i class="m {st.overlay ?? (st.done ? 'done' : 'todo')}" title={st.label}></i>{/each}
        </span>
        <span class="tile-foot"><span class="tile-status {status.tone}"><i></i>{status.text}</span><span>{when(run.createdAt)}</span></span>
      </span>
    </button>
  {/if}
  {#if !asking}
    <button type="button" class="tile-del" data-delete-run={run.id} aria-label="刪除這筆分析" title="刪除這筆分析" onclick={ask}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 5h10M7.5 5V3.5h3V5M5.5 5l.7 9.5h5.6l.7-9.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="tile-ask" id="delete-ask-{run.id}" role="alertdialog" aria-label="刪除這筆分析" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && !busy && (asking = false)}>
      <p class="ask-q">刪除「{title}」？刪除後不能復原。</p>
      {#if run.published}<p class="ask-note" data-note="published">也會取消發佈。</p>{/if}
      {#if running}<p class="ask-note" data-note="running">進行中的步驟會停止。</p>{/if}
      {#if error}<p class="ask-err" role="alert">{error}</p>{/if}
      <div class="ask-btns">
        <button class="btn small danger" type="button" data-delete-ok bind:this={okBtn} disabled={busy} onclick={confirm}>{busy ? '刪除中…' : '刪除'}</button>
        <button class="btn small" type="button" data-delete-no disabled={busy} onclick={() => (asking = false)}>取消</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .tile-wrap { position: relative; display: flex; }
  .tile-wrap > :global(.tile) { flex: 1 1 auto; min-width: 0; }
  .tile-del { position: absolute; top: 10px; right: 10px; z-index: 2; width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--surface) 88%, transparent); color: var(--ink); box-shadow: var(--shadow-s); cursor: pointer; opacity: 0; transition: opacity 0.15s; }
  .tile-wrap:hover .tile-del, .tile-wrap:focus-within .tile-del { opacity: 1; }
  .tile-del:hover { color: var(--attack); }
  @media (hover: none) { .tile-del { opacity: 1; } }
  .tile-ask { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; justify-content: center; gap: 8px; padding: 22px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .ask-q { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
  .ask-note { margin: 0; font-size: 14px; color: var(--muted); }
  .ask-err { margin: 0; font-size: 14px; color: var(--attack); }
  .ask-btns { display: flex; gap: 10px; margin-top: 6px; }
  .btn.danger { background: var(--attack); color: #fff; }
</style>
