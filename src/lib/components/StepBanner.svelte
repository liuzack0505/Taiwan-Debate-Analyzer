<script lang="ts">
  import type { StepId, StepState } from '../client/util.ts';

  // 五個步驟的列：每步前面一個圓形表示狀態（打勾＝做完、實心＝現在看的、灰色＝還沒做），沒有狀態文字。
  // 只依傳進來的狀態畫，不呼叫 API；onPick 沒給就不能點（新分析頁），onRedo 沒給就沒有重做
  let { steps, onPick, onRedo }: { steps: StepState[]; onPick?: (id: StepId) => void; onRedo?: (id: StepId) => void } = $props();

  // 給讀螢幕的人的狀態（畫面上不顯示文字）
  const speak = (st: StepState) => (st.overlay === 'failed' ? '失敗' : st.overlay === 'running' ? '進行中' : st.done ? '已完成' : st.open ? '現在這一步' : '還沒做');
</script>

<nav class="banner" id="step-banner" aria-label="分析步驟">
  {#each steps as st, i (st.id)}
    <div class="bstep" class:open={st.open}>
      <button type="button" class="bbtn" data-step={st.id} aria-current={st.open ? 'step' : undefined} aria-label="{i + 1} {st.label}，{speak(st)}" disabled={!onPick} onclick={() => onPick?.(st.id)}>
        {#if st.overlay === 'failed'}
          <span class="bc failed" data-state="failed">!</span>
        {:else if st.overlay === 'running'}
          <span class="bc running" class:open={st.open} data-state="running">{i + 1}</span>
        {:else if st.open}
          <span class="bc open" data-state="open">{i + 1}</span>
        {:else if st.done}
          <span class="bc done" data-state="done"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7.4l2.6 2.5L11 4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
        {:else}
          <span class="bc todo" data-state="todo">{i + 1}</span>
        {/if}
        <span class="blabel">{st.label}</span>
      </button>
      {#if st.redo && onRedo}
        <button type="button" class="bredo" data-redo={st.id} aria-label="重做{st.label}" onclick={() => onRedo(st.id)}>重做</button>
      {/if}
    </div>
  {/each}
</nav>
