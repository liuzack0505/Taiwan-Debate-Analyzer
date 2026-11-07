<script lang="ts">
  import type { SummaryFile } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';
  import Badge from '../Badge.svelte';

  // 探索頁右邊的結論（政見摘要）：每位候選人的方向和主張；點一項主張，畫布標出它依據的單位
  let {
    summary,
    who,
    selected,
    onIdea,
  }: {
    summary: SummaryFile | null;
    who: (id: string) => Who;
    /** 選了的主張的鍵（候選人|方向|主張） */
    selected: string | null;
    onIdea: (key: string) => void;
  } = $props();
</script>

<aside class="ex-conclusion" id="ex-conclusion" aria-labelledby="ex-conclusion-h">
  <h2 id="ex-conclusion-h">結論</h2>
  {#if !summary}
    <p class="ex-none" id="ex-no-summary">還沒有產生結論。到「政見摘要」那一步產生之後，這裡會列出每位候選人的政見，點一項就會標出它依據的發言。</p>
  {:else}
    {#each summary.candidates as c (c.id)}
      <section class="ex-cand" data-cand={c.id}>
        <h3><Badge who={who(c.id)} variant="dot" /></h3>
        {#if c.error}<p class="ex-none">這位候選人的摘要沒有做成。</p>{/if}
        {#each c.directions as d, di (di)}
          <div class="ex-dir">
            <h4>{d.title}</h4>
            <ul>
              {#each d.ideas as idea, ii (ii)}
                {@const k = `${c.id}|${di}|${ii}`}
                <li>
                  <button type="button" class="ex-idea" class:on={selected === k} data-idea={k} aria-pressed={selected === k} onclick={() => onIdea(k)}>
                    {idea.text}<span class="n">{idea.sentenceIds.length} 句</span>
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/each}
      </section>
    {/each}
  {/if}
</aside>

<style>
  .ex-conclusion { width: 440px; display: flex; flex-direction: column; gap: 20px; }
  .ex-conclusion > h2 { margin: 0; font-size: 30px; }
  .ex-none { margin: 0; font-size: 16px; color: var(--muted); line-height: 1.7; }
  .ex-cand { background: var(--surface); border-radius: 24px; padding: 22px 24px; box-shadow: var(--shadow-s); }
  .ex-cand h3 { margin: 0 0 8px; font-size: 19px; }
  .ex-dir h4 { margin: 14px 0 6px; font-size: 16px; color: var(--muted); font-weight: 600; }
  .ex-dir ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .ex-idea { width: 100%; text-align: left; padding: 10px 12px; border: 1px solid transparent; border-radius: 14px; background: var(--paper); color: var(--ink); font-size: 15px; line-height: 1.6; cursor: pointer; }
  .ex-idea:hover { border-color: var(--rule); }
  .ex-idea.on { border-color: var(--accent); background: var(--accent-tint); }
  .ex-idea .n { margin-left: 8px; font-size: 12px; color: var(--muted); white-space: nowrap; }
</style>
