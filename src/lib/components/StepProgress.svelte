<script lang="ts">
  // 一個步驟在伺服器上跑的時候：進度（進度條加文字，或只有文字）和「取消」。開始的按鈕留在各步驟自己的畫面
  import type { StepJob } from '#lib/client/step-job.svelte.ts';

  let { job, id, cancelId, bar = false }: { job: StepJob; id: string; cancelId: string; bar?: boolean } = $props();
  let width = $derived(job.progress?.total ? ((job.progress.done ?? 0) / job.progress.total) * 100 : 0);
</script>

{#if bar}
  <div class="progress" {id}><div class="bar"><i style="width:{width}%"></i></div><span>{job.progressText}</span></div>
{:else}
  <span {id}>{job.progressText}</span>
{/if}
<button class="btn" id={cancelId} type="button" onclick={() => job.cancel()}>取消</button>
