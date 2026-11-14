<script lang="ts">
  import type { ChainVerdict } from '../shared/explore.ts';
  import { ANSWERED_OPTIONS } from '../shared/label-edits.ts';
  import { VERDICT_ICONS } from '../shared/labels.ts';

  // 一個問題對一位候選人的回答判斷：圖示、名字和判斷。給了 onVerdict 就是選單（第 4 步的討論點分頁），沒給就是文字（探索頁）。
  // 改過的標「已修改」，選單裡模型原本的答案標「（模型）」
  let {
    v,
    name,
    L,
    onVerdict,
    model = null,
    changed = false,
  }: {
    v: ChainVerdict;
    /** 候選人的名字 */
    name: string;
    L: (kind: string, key: string) => string;
    onVerdict?: (key: string, answered: string) => void;
    /** 模型的判斷（沒有是 null） */
    model?: string | null;
    changed?: boolean;
  } = $props();
</script>

<span class="vd-chip vd-edit" data-verdict-key={v.key} data-answered={v.answered}>
  <i class="vd-ico" data-answered={v.answered} aria-hidden="true">{VERDICT_ICONS[v.answered] ?? ''}</i>
  <span class="vd-who">{name}</span>
  {#if onVerdict}
    <select class="vd-select" data-verdict={v.key} aria-label="{name}有沒有回答這個問題" value={v.answered} onchange={(e) => onVerdict(v.key, e.currentTarget.value)}>
      {#each ANSWERED_OPTIONS as a (a)}<option value={a}>{L('answered', a)}{model === a && changed ? '（模型）' : ''}</option>{/each}
    </select>
  {:else}
    <span>{L('answered', v.answered)}</span>
  {/if}
</span>
{#if changed}<span class="edit-mark" data-verdict-edited={v.key}>已修改</span>{/if}

<style>
  .vd-edit { position: relative; min-height: 32px; padding-right: 4px; }
  .vd-who { color: var(--muted); }
  .vd-select { appearance: none; -webkit-appearance: none; min-height: 28px; padding: 0 18px 0 2px; border: 0; background: transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%2362666f'/%3E%3C/svg%3E") no-repeat right 4px center; color: var(--ink); font: inherit; cursor: pointer; }
</style>
