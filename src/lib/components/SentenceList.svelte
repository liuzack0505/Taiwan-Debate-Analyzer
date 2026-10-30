<script lang="ts">
  import { fmtTime } from '../shared/segment.ts';
  import type { Label, Sentence } from '../shared/types.ts';
  import { FN, FN_VAR, type Who } from '../client/util.ts';
  import Badge from './Badge.svelte';

  // 逐句清單：可以依候選人、類別、低信心篩選。editable 時每句可以手動改類別（onOverride）；唯讀時只顯示類別。不呼叫 API
  let {
    sentences,
    labels,
    eff,
    overrides,
    links,
    cands,
    who,
    L,
    low = 0.5,
    editable = false,
    filter = $bindable({ cand: 'all', fn: 'all', low: false }),
    onSeek = () => {},
    onOverride = () => {},
  }: {
    sentences: Sentence[];
    labels: Map<string, Label>;
    eff: (id: string) => string | undefined;
    overrides: Map<string, string>;
    links: Map<string, string>;
    cands: Who[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    low?: number;
    editable?: boolean;
    filter?: { cand: string; fn: string; low: boolean };
    onSeek?: (t: number) => void;
    onOverride?: (id: string, fn: string) => void;
  } = $props();

  let sentById = $derived(new Map(sentences.map((s) => [s.id, s])));
  let rows = $derived(
    sentences
      .filter((s) => labels.has(s.id))
      .filter((s) => (filter.cand === 'all' || s.speaker === filter.cand) && (filter.fn === 'all' || eff(s.id) === filter.fn))
      .filter((s) => !filter.low || labels.get(s.id)!.functionConfidence < low)
  );
</script>

<h3>逐句清單</h3>
<div class="filters">
  <select data-filter="cand" aria-label="篩選候選人" bind:value={filter.cand}>
    <option value="all">全部候選人</option>
    {#each cands as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
  </select>
  <select data-filter="fn" aria-label="篩選類別" bind:value={filter.fn}>
    <option value="all">全部類別</option>
    {#each FN as x (x)}<option value={x}>{L('function', x)}</option>{/each}
  </select>
  <label><input type="checkbox" data-filter="low" bind:checked={filter.low} /> 只看信心偏低</label>
</div>
<div class="scroll-x">
  <table id="sentence-list">
    <thead><tr><th>時間</th><th>講者</th><th>句子</th><th>類別</th><th>信心</th><th>主題</th><th>對象</th><th>防禦方式</th></tr></thead>
    <tbody>
      {#each rows as s (s.id)}
        {@const l = labels.get(s.id)!}
        {@const fn = eff(s.id) ?? 'other'}
        {@const conf = l.functionConfidence}
        {@const linked = links.get(s.id)}
        <tr data-sentence={s.id}>
          <td><button class="ts" type="button" data-seek={s.start} onclick={() => onSeek(s.start)}>{fmtTime(s.start)}</button></td>
          <td><Badge who={who(s.speaker)} withName={false} /></td>
          <td class="sent-text">{s.display ?? s.text}{#if linked && sentById.get(linked)}<div class="hint" style="margin:4px 0 0">回應：{sentById.get(linked)!.text}</div>{/if}</td>
          <td>
            {#if editable}
              <select class="fn-select" data-override={s.id} style="--k:{FN_VAR[fn]}" aria-label="修正分類" value={fn} onchange={(e) => onOverride(s.id, e.currentTarget.value)}>
                {#each FN as x (x)}<option value={x}>{L('function', x)}</option>{/each}
              </select>
            {:else}
              <span class="fn-label" style="--k:{FN_VAR[fn]}">{L('function', fn)}</span>
            {/if}
            {#if overrides.has(s.id)}<div class="hint" style="margin:2px 0 0">已手動修正</div>{/if}
          </td>
          <td class="num" class:low={conf < low} title={conf < low ? '信心偏低，建議複查' : ''}>{Math.round(conf * 100)}%</td>
          <td>{fn === 'other' ? '' : L('topic', l.topic)}</td>
          <td>
            {#if fn === 'attack' || fn === 'defense'}{#if l.target === 'other_actor'}非候選人{:else if l.target !== 'none'}<Badge who={who(l.target)} />{/if}{/if}
          </td>
          <td>{fn === 'defense' && l.defenseType !== 'not_defense' ? L('defense', l.defenseType) : ''}</td>
        </tr>
      {:else}
        <tr><td colspan="8" class="empty">沒有符合條件的句子。</td></tr>
      {/each}
    </tbody>
  </table>
</div>
