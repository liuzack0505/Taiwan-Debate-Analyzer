<script lang="ts">
  import { fmtTime } from '#lib/shared/segment.ts';
  import type { Bundle } from '#lib/shared/publish.ts';
  import type { Who } from '#lib/client/util.ts';
  import Badge from '#lib/components/Badge.svelte';

  // 公開頁的政見摘要：每位候選人一張卡，最多三個方向，每項主張一個時間（依據的最早一句），時間按鈕只回報 onSeek。唯讀
  let { summary, cands, starts, onSeek = () => {} }: { summary: Bundle['summary']; cands: Who[]; starts: Map<string, number>; onSeek?: (t: number) => void } = $props();
  const timeOf = (ids: string[]) => {
    const t = ids.map((id) => starts.get(id)).filter((x): x is number => x !== undefined);
    return t.length ? Math.min(...t) : null;
  };
</script>

{#if summary}
  <section class="sec" id="public-summary" aria-labelledby="h-policy">
    <h2 id="h-policy">政見摘要</h2>
    <div class="summary-cands">
      {#each cands as c (c.id)}
        {@const r = summary.candidates.find((x) => x.id === c.id)}
        {#if r}
          <article class="summary-cand" data-cand={c.id}>
            <div class="sc-head"><h3><Badge who={c} variant="sm" /></h3></div>
            {#each r.directions as d, di (di)}
              <div class="direction">
                <h4>{d.title}</h4>
                <ul class="ideas">
                  {#each d.ideas as idea, ii (ii)}
                    {@const t = timeOf(idea.sentenceIds)}
                    <li class="idea"><span class="idea-text">{idea.text}</span>{#if t !== null} <button class="ts" type="button" data-seek={t} onclick={() => onSeek(t)}>{fmtTime(t)}</button>{/if}</li>
                  {/each}
                </ul>
              </div>
            {/each}
          </article>
        {/if}
      {/each}
    </div>
  </section>
{/if}
