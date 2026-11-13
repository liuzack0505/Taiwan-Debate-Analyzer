<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import Exchanges from './Exchanges.svelte';
  import SentenceList from './SentenceList.svelte';
  import Stats from './Stats.svelte';

  let low = $derived(app.config?.lowConfidence ?? 0.5);
  let lowCount = $derived([...app.labels.values()].filter((l) => l.functionConfidence < low).length);
  // 「只看這 N 句」：篩出低信心的句子，捲到清單
  function onlyLow() {
    app.filter.low = true;
    document.querySelector('#sentence-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

<div class="results" id="step-results">
  {#if app.stale}
    <div class="notice stale"><p>講者與段落在分析後有更動，下面是舊的結果。</p><button class="btn small" type="button" data-rerun onclick={() => app.startAnalysis('restart')}>重新分析</button></div>
  {/if}
  {#if app.repliesStale}
    <div class="notice stale" id="results-replies-stale"><p>段落在回應分析之後改過了，下面的回應連結、回答判斷和追問還是用舊的段落做的。</p><button class="btn small" type="button" data-redo-replies disabled={app.analyzing} onclick={() => app.startAnalysis('replies')}>只重做回應分析</button></div>
  {/if}
  {#if app.partial}
    <div class="notice stale">
      <p>{#if app.labelsComplete}回應分析還沒完成：分類都做完了，下面是目前的部分結果。{:else}分析還沒完成：已分析 {app.labels.size} / {app.analysisExpected()} 句，下面是目前的部分結果。{/if}</p>
      <span class="row"><button class="btn small primary" type="button" data-continue onclick={() => app.startAnalysis('continue')}>接續分析</button><button class="btn small" type="button" data-restart onclick={() => app.startAnalysis('restart')}>從第 1 批重跑</button></span>
    </div>
  {/if}
  {#if lowCount}
    <div class="notice" id="low-notice">
      <p>有 <strong>{lowCount} 句</strong>信心低於 {Math.round(low * 100)}%，建議到發言清單複查。</p>
      <button class="btn" id="only-low" type="button" onclick={onlyLow}>只看這 {lowCount} 句</button>
    </div>
  {/if}

  <Stats sentences={app.sentences} labels={app.viewLabels} eff={app.eff} parentOf={app.parentOf} cands={app.cands} who={app.who} L={app.L} sections={app.sections} onSeek={(t) => app.seek(t)} />

  <Exchanges units={app.sentences} judgmentKeys={app.judgmentKeys} judgmentOf={app.judgmentOf} sections={app.sections} cands={app.cands} L={app.L} analyzed={app.hasExchanges} />

  <SentenceList
    sentences={app.sentences}
    labels={app.viewLabels}
    eff={app.eff}
    cands={app.cands}
    who={app.who}
    L={app.L}
    {low}
    editable
    bind:filter={app.filter}
    onSeek={(t) => app.seek(t)}
    onOverride={(id, fn) => app.setOverride(id, fn)}
    onEdit={(id, patch) => app.setEdit(id, patch)}
  />
</div>

