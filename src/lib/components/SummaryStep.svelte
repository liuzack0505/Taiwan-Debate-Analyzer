<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import PolicySummary from './PolicySummary.svelte';

  // 第 5 步「政見摘要」：只有政見摘要（標題和按鈕在 PolicySummary 自己的標題列）
</script>

<div class="results" id="step-summary">
  <PolicySummary
    page
    summary={app.summary}
    stale={app.summaryStale}
    cands={app.cands}
    sentences={app.sentences}
    canStart={app.canSummarize}
    running={app.summaryRunning}
    progress={app.summaryProgress}
    error={app.summaryError}
    failed={app.currentRun?.stages?.summary?.status === 'failed'}
    onStart={(mode) => app.startSummary(mode)}
    onCancel={() => app.cancelSummary()}
    onSeek={(t) => app.seek(t)}
  />
</div>
