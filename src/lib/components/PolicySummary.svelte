<script lang="ts">
  import { fmtTime } from '../shared/segment.ts';
  import type { Sentence, SummaryFile } from '../shared/types.ts';
  import type { Who } from '../client/util.ts';
  import Badge from './Badge.svelte';

  // 政見摘要：每位候選人最多三個政見方向，每個方向有幾項更具體的主張，每項主張都附上依據的句子（時間按鈕跳到影片，也可以看原句）。
  // 只依傳進來的資料畫，不呼叫 API；按鈕只回報 onStart / onCancel，時間按鈕只回報 onSeek（和統計元件一樣，唯讀網站也能用）
  let {
    summary,
    stale = [],
    cands,
    sentences,
    canStart = false,
    running = false,
    progress = null,
    error = '',
    failed = false,
    editable = true,
    onStart = () => {},
    onCancel = () => {},
    onSeek = () => {},
  }: {
    summary: SummaryFile | null;
    stale?: string[];
    cands: Who[];
    sentences: Sentence[];
    canStart?: boolean;
    running?: boolean;
    progress?: { done: number; total: number } | null;
    error?: string;
    failed?: boolean; // 摘要這個步驟失敗（有候選人沒做成、被取消或被中斷）
    editable?: boolean;
    onStart?: (mode: 'restart' | 'continue') => void;
    onCancel?: () => void;
    onSeek?: (t: number) => void;
  } = $props();

  let sentById = $derived(new Map(sentences.map((s) => [s.id, s])));
  let open = $state<Record<string, boolean>>({});
  let hasResult = $derived(Boolean(summary?.candidates.length));
  let retryable = $derived(failed && hasResult);
  const toggle = (key: string) => (open[key] = !open[key]);
</script>

<div class="policy-summary" id="policy-summary">
  <h3>政見摘要</h3>
  <p class="hint">
    每位候選人最多三個政見方向，每個方向有幾項更具體的主張，都附上依據的句子。只用候選人自己說的政見（自我宣揚，和對自己政績的質疑所做的防禦），攻擊別人的句子不算。
    候選人的政見句子會送到 OpenRouter 和該模型的供應商（免費模型的供應商可能保留這些文字）；摘要只依據這些句子。
  </p>

  {#if editable}
    <div class="actions" id="summary-actions">
      {#if running}
        <span id="summary-progress">政見摘要進行中…{#if progress?.total}（第 {Math.min(progress.done + 1, progress.total)} / {progress.total} 位候選人）{/if}（可以關掉網頁，伺服器會繼續跑）</span>
        <button class="btn small ghost" id="cancel-summary" type="button" onclick={() => onCancel()}>取消</button>
      {:else if retryable}
        <button class="btn small primary" id="retry-summary" type="button" disabled={!canStart} onclick={() => onStart('continue')}>重試沒做完的</button>
        <button class="btn small ghost" id="restart-summary" type="button" disabled={!canStart} onclick={() => onStart('restart')}>全部重做</button>
      {:else}
        <button class="btn small primary" id="start-summary" type="button" disabled={!canStart} onclick={() => onStart('restart')}>{hasResult ? '重新產生政見摘要' : '產生政見摘要'}</button>
      {/if}
    </div>
  {/if}
  {#if error && !running}<p class="status error" id="summary-error">{error}</p>{/if}
  {#if stale.length && !running}
    <div class="stale" id="summary-stale">分類改過，下面有 {stale.length} 位候選人的政見摘要可能已過時（改過的類別會影響送出的句子）。{#if editable}<button class="btn small ghost" type="button" disabled={!canStart} onclick={() => onStart('restart')}>重新產生</button>{/if}</div>
  {/if}

  {#if hasResult}
    <div class="summary-cands">
      {#each cands as c (c.id)}
        {@const r = summary?.candidates.find((x) => x.id === c.id)}
        {#if r}
          <section class="summary-cand" data-cand={c.id}>
            <h4><Badge who={c} />{#if stale.includes(c.id)}<span class="trim-tag" data-stale>可能已過時</span>{/if}</h4>
            {#if r.error}
              <p class="status error" data-cand-error>這位候選人沒有做成：{r.error}</p>
            {:else if !r.directions.length}
              <p class="hint">沒有政見句子可以整理。</p>
            {:else}
              {#if r.truncated}<p class="hint">這位候選人的政見句子很多，只用了前面的 {r.inputIds.length} 句。</p>{/if}
              <ol class="directions">
                {#each r.directions as d, di (di)}
                  <li class="direction">
                    <h5>{d.title}</h5>
                    <ul class="ideas">
                      {#each d.ideas as idea, ii (ii)}
                        {@const key = `${c.id}:${di}:${ii}`}
                        <li class="idea">
                          <span class="idea-text">{idea.text}</span>
                          <span class="cites-ts">
                            {#each idea.sentenceIds as sid (sid)}
                              {@const s = sentById.get(sid)}
                              {#if s}<button class="ts" type="button" data-seek={s.start} onclick={() => onSeek(s.start)}>{fmtTime(s.start)}</button>{/if}
                            {/each}
                          </span>
                          <button class="btn small ghost" type="button" data-toggle aria-expanded={Boolean(open[key])} onclick={() => toggle(key)}>{open[key] ? '收起原句' : '看原句'}</button>
                          {#if open[key]}
                            <ul class="cites">
                              {#each idea.sentenceIds as sid (sid)}
                                {@const s = sentById.get(sid)}
                                <li data-cite>{#if s}<span class="ts-time">{fmtTime(s.start)}</span> {s.text}{:else}（找不到這句：{sid}）{/if}</li>
                              {/each}
                            </ul>
                          {/if}
                        </li>
                      {/each}
                    </ul>
                  </li>
                {/each}
              </ol>
            {/if}
          </section>
        {/if}
      {/each}
    </div>
  {/if}
</div>
