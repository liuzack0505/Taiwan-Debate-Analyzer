<script lang="ts">
  import { sectionAt, type Section } from '../shared/exchanges.ts';
  import type { JudgmentValue } from '../shared/label-edits.ts';
  import type { Sentence } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';
  import { IMPLICIT_NOTE, VERDICT_ICONS } from '../shared/labels.ts';
  import Badge from './Badge.svelte';

  // 交鋒：每位候選人在提問段和交叉詰問段被問的問題，有回答、隱含回答、沒有回答各幾個，沒有回答時最常見的方式。
  // 回應鏈要怎麼顯示還沒決定，先只顯示這張表。只依傳進來的資料畫，不呼叫 API
  let {
    units,
    judgmentKeys,
    judgmentOf,
    sections,
    cands,
    L,
    analyzed,
  }: {
    units: Sentence[];
    judgmentKeys: string[];
    judgmentOf: (key: string) => JudgmentValue | null;
    sections: Section[] | null;
    cands: Who[];
    L: (kind: string, key: string) => string;
    analyzed: boolean;
  } = $props();

  let byId = $derived(new Map(units.map((u) => [u.id, u])));

  // 統計：每位候選人在提問段、交叉詰問段，被問的問題有沒有回答，沒有回答時的方式
  const KINDS = ['question', 'cross'] as const;
  const ANSWERS = ['reply', 'implicit', 'none'] as const;
  let counts = $derived.by(() => {
    const out: Record<string, Record<string, { reply: number; implicit: number; none: number; types: Record<string, number> }>> = {};
    for (const c of cands) out[c.id] = Object.fromEntries(KINDS.map((k) => [k, { reply: 0, implicit: 0, none: 0, types: {} }]));
    for (const key of judgmentKeys) {
      const [q, cid] = key.split(':');
      const j = judgmentOf(key);
      const qu = byId.get(q);
      if (!j || !qu || !out[cid]) continue;
      const kind = sectionAt(sections, qu.cue);
      if (kind === 'statement') continue;
      const box = out[cid][kind];
      box[j.answered as 'reply' | 'implicit' | 'none']++;
      if (j.nonReply) box.types[j.nonReply] = (box.types[j.nonReply] || 0) + 1;
    }
    return out;
  });
  const top = (types: Record<string, number>) =>
    Object.entries(types)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
</script>

<section class="sec" id="exchanges" aria-labelledby="h-exchanges">
  <h2 id="h-exchanges">交鋒</h2>
  {#if !analyzed}
    <p class="empty" id="exchanges-none">這份分析沒有分析提問與交叉詰問。重新分析之後，這裡會列出每位候選人被問的問題有沒有回答。</p>
  {:else}
    <div class="ex-counts scroll-x">
      <table class="ex-table" id="exchange-counts">
        <thead><tr><th scope="col">候選人</th>{#each KINDS as k (k)}<th scope="col">{L('section', k)}：被問的問題</th>{/each}</tr></thead>
        <tbody>
          {#each cands as c (c.id)}
            <tr data-cand={c.id}>
              <th scope="row"><Badge who={c} variant="dot" /></th>
              {#each KINDS as k (k)}
                {@const b = counts[c.id][k]}
                <td data-kind={k}>
                  {#if b.reply + b.implicit + b.none}
                    <span class="ex-n">{#each ANSWERS as a, i (a)}{#if i}・{/if}<span class="ex-v" data-answered={a}><i class="vd-ico" data-answered={a} aria-hidden="true">{VERDICT_ICONS[a]}</i>{L('answered', a)} {b[a]}</span>{/each}</span>
                    {#each top(b.types) as [t, n] (t)}<small class="ex-type">{L('nonReply', t)}<span class="ex-tn">{' '}{n}</span></small>{/each}
                  {:else}<span class="none-mark">—</span>{/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="ex-legend" id="exchanges-legend">{IMPLICIT_NOTE}</p>
  {/if}
</section>

<style>
  .ex-v { white-space: nowrap; }
  .ex-v .vd-ico { margin-right: 2px; }
  .ex-legend { margin: 8px 6px 0; font-size: var(--fs-2xs); color: var(--muted); }
</style>
