<script lang="ts">
  import { goto } from '$app/navigation';
  import type { RunSummary } from '../client/app.svelte.ts';
  import { KIND_LABEL, stepStates, tileStatus } from '../client/util.ts';

  let { run }: { run: RunSummary } = $props();

  const when = (t?: string) => (t ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  let steps = $derived(stepStates(run));
  let status = $derived(tileStatus(steps));
  let title = $derived(run.source?.title || run.source?.url || KIND_LABEL[run.source?.kind] || '分析');
  let thumb = $derived(run.source?.videoId ? `https://i.ytimg.com/vi/${run.source.videoId}/hqdefault.jpg` : '');
  let broken = $state(false); // 縮圖載不進來：改用中性的底圖
</script>

{#if run.unreadable}
  <div class="tile unreadable" data-run={run.id} title={run.error || ''}>
    <span class="tile-pic"></span>
    <span class="tile-body"><span class="tile-title">讀不了的紀錄 {run.id.slice(0, 8)}</span><span class="tile-meta">這筆紀錄讀不了，點了也打不開。</span></span>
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
