<script lang="ts">
  import { fmtTime } from '../shared/segment.ts';
  import type { Label, Sentence } from '../shared/types.ts';
  import { FN, FN_VAR, type Who } from '../client/util.ts';
  import Badge from './Badge.svelte';

  // 逐句清單：可以依候選人、類別、低信心篩選，一次顯示一部分（顯示更多）。editable 時類別是下拉的小藥丸，可以手動改類別（onOverride）；
  // 唯讀時只顯示類別。不呼叫 API
  let {
    sentences,
    labels,
    eff,
    cands,
    who,
    L,
    low = 0.5,
    editable = false,
    filter = $bindable({ cand: 'all', fn: 'all', low: false }),
    pageSize = 20,
    onSeek = () => {},
    onOverride = () => {},
  }: {
    sentences: Sentence[];
    labels: Map<string, Label>;
    eff: (id: string) => string | undefined;
    cands: Who[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    low?: number;
    editable?: boolean;
    filter?: { cand: string; fn: string; low: boolean };
    pageSize?: number;
    onSeek?: (t: number) => void;
    onOverride?: (id: string, fn: string) => void;
  } = $props();

  let extra = $state(0); // 按了幾次「顯示更多」之後多顯示的句數
  let shown = $derived(pageSize + extra);
  let rows = $derived(
    sentences
      .filter((s) => labels.has(s.id))
      .filter((s) => (filter.cand === 'all' || s.speaker === filter.cand) && (filter.fn === 'all' || eff(s.id) === filter.fn))
      .filter((s) => !filter.low || labels.get(s.id)!.functionConfidence < low)
  );
  // 換了篩選就從頭顯示
  $effect(() => {
    void [filter.cand, filter.fn, filter.low];
    extra = 0;
  });
</script>

<section class="sec" id="sentence-section" aria-labelledby="h-list">
  <h2 id="h-list">逐句清單</h2>
  <div class="list-card">
    <div class="filters">
      <div class="group">
        <span>候選人</span>
        <button class="fpill" type="button" data-filter-cand="all" aria-pressed={filter.cand === 'all'} onclick={() => (filter.cand = 'all')}>全部</button>
        {#each cands as c (c.id)}<button class="fpill" type="button" data-filter-cand={c.id} aria-pressed={filter.cand === c.id} onclick={() => (filter.cand = c.id)}>{c.name || c.label}</button>{/each}
      </div>
      <div class="group">
        <span>類別</span>
        <button class="fpill" type="button" data-filter-fn="all" aria-pressed={filter.fn === 'all'} onclick={() => (filter.fn = 'all')}>全部</button>
        {#each FN as x (x)}<button class="fpill" type="button" data-filter-fn={x} aria-pressed={filter.fn === x} onclick={() => (filter.fn = x)}>{L('function', x)}</button>{/each}
      </div>
      <label><input type="checkbox" data-filter="low" bind:checked={filter.low} />只看信心低於 {Math.round(low * 100)}% 的句子</label>
    </div>
    <div class="scroll-x">
      <table class="sent-table" id="sentence-list">
        <thead><tr><th scope="col">時間</th><th scope="col">講者</th><th scope="col">句子</th><th scope="col">類別</th><th scope="col">信心</th></tr></thead>
        <tbody>
          {#each rows.slice(0, shown) as s (s.id)}
            {@const conf = labels.get(s.id)!.functionConfidence}
            {@const fn = eff(s.id) ?? 'other'}
            <tr data-sentence={s.id} class:low={conf < low}>
              <td><button class="ts" type="button" data-seek={s.start} onclick={() => onSeek(s.start)}>{fmtTime(s.start)}</button></td>
              <td class="who-cell"><Badge who={who(s.speaker)} variant="dot" /></td>
              <td class="text-cell">{s.display ?? s.text}</td>
              <td class="cat-cell">
                <span class="fn-pill" style="--k:{FN_VAR[fn]}">
                  <i></i>
                  {#if editable}
                    <select class="fn-select" data-override={s.id} aria-label="修正分類" value={fn} onchange={(e) => onOverride(s.id, e.currentTarget.value)}>
                      {#each FN as x (x)}<option value={x}>{L('function', x)}</option>{/each}
                    </select>
                  {:else}{L('function', fn)}{/if}
                </span>
              </td>
              <td class="conf"><b>{Math.round(conf * 100)}%</b>{#if conf < low}<small>建議複查</small>{/if}</td>
            </tr>
          {:else}
            <tr><td colspan="5" class="empty">沒有符合條件的句子。</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <div class="list-foot">
      <span id="sentence-count">顯示 {Math.min(shown, rows.length)} / {rows.length} 句</span>
      {#if shown < rows.length}<button class="btn small" id="sentence-more" type="button" onclick={() => (extra += pageSize)}>顯示更多</button>{/if}
    </div>
  </div>
</section>
