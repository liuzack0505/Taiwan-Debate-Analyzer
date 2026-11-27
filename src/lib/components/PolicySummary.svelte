<script lang="ts">
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence, SummaryFile } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';
  import Badge from './Badge.svelte';

  // 政見摘要：每位候選人最多三個政見方向，每個方向有幾項更具體的主張，每項主張附一個時間（依據的第一句，跳到那一句）。
  // 只依傳進來的資料畫，不呼叫 API，沒有開始／取消的按鈕（第 5 步的頁面自己有）；時間按鈕只回報 onSeek；沒給 onSeek 時間就只是文字（公開網站的統計頁沒有影片）
  let {
    summary,
    stale = [],
    cands,
    sentences,
    editable = true,
    page = false,
    headless = false,
    onSeek,
  }: {
    summary: SummaryFile | null;
    stale?: string[];
    cands: Who[];
    sentences: Sentence[];
    editable?: boolean;
    page?: boolean; // 當作一整頁（第 5 步）：標題是頁面的大標題
    headless?: boolean; // 第 5 步的頁面自己畫標題、說明和按鈕（StepHead）：這裡只畫每位候選人的結果
    onSeek?: (t: number) => void;
  } = $props();

  let sentById = $derived(new Map(sentences.map((s) => [s.id, s])));
  let hasResult = $derived(Boolean(summary?.candidates.length));
  // 一項主張的時間：依據的句子裡最早的一句
  const timeOf = (ids: string[]) => {
    const t = ids.map((id) => sentById.get(id)?.start).filter((x): x is number => x !== undefined);
    return t.length ? Math.min(...t) : null;
  };
</script>

<section class="sec policy-summary" class:page id="policy-summary" aria-labelledby={headless ? undefined : "h-policy"} aria-label={headless ? "政見摘要" : undefined}>
  {#if !headless}
  <div class="summary-head">
    {#if page}<h1 id="h-policy">政見摘要</h1>{:else}<h2 id="h-policy">政見摘要</h2>{/if}
  </div>
  {/if}

  {#if hasResult}
    <div class="summary-cands">
      {#each cands as c (c.id)}
        {@const r = summary?.candidates.find((x) => x.id === c.id)}
        {#if r}
          {@const old = stale.includes(c.id)}
          <article class="summary-cand" data-cand={c.id}>
            <div class="sc-head">
              <h3><Badge who={c} variant="sm" /></h3>
              {#if r.error}<span class="chip-s old">沒有做成</span>{:else if old}<span class="chip-s old" data-stale>可能已過時</span>{:else if editable}<span class="chip-s">已產生</span>{/if}
            </div>
            {#if r.error}
              <p class="status error" data-cand-error>這位候選人沒有做成：{r.error}</p>
            {:else if !r.directions.length}
              <p class="empty">沒有政見句子可以整理。</p>
            {:else}
              {#each r.directions as d, di (di)}
                <div class="direction">
                  <h4>{d.title}</h4>
                  <ul class="ideas">
                    {#each d.ideas as idea, ii (ii)}
                      {@const t = timeOf(idea.sentenceIds)}
                      <li class="idea"><span class="idea-text">{idea.text}</span>{#if t !== null} {#if onSeek}<button class="ts" type="button" data-seek={t} onclick={() => onSeek(t)}>{fmtTime(t)}</button>{:else}<span class="ts" data-time={t}>{fmtTime(t)}</span>{/if}{/if}</li>
                    {/each}
                  </ul>
                </div>
              {/each}
            {/if}
          </article>
        {/if}
      {/each}
    </div>
  {/if}
</section>
