<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { RESULTS_TABS, type ResultsTab } from '../client/util.ts';
  import Exchanges from './Exchanges.svelte';
  import PointsTab from './PointsTab.svelte';
  import SentenceList from './SentenceList.svelte';
  import Stats from './Stats.svelte';

  // 第 4 步的結果：提醒在上面，下面分三個分頁：統計（看）、單位（改每個單位的分類）、討論點（改哪些單位在談同一件事）。
  // 一次只顯示一個分頁；分頁記在網址的 ?tab=
  const TAB_LABELS: Record<ResultsTab, string> = { stats: '統計', units: '單位', points: '討論點' };
  let tab = $derived(app.resultsTab);
  let pointCount = $derived(app.viewPoints.filter((p) => p.units.length >= 2).length);
  let low = $derived(app.config?.lowConfidence ?? 0.5);
  let lowCount = $derived([...app.labels.values()].filter((l) => l.functionConfidence < low).length);
  let tabEls = $state<Record<string, HTMLButtonElement>>({});
  // 左右鍵換分頁（焦點跟著走），Home、End 到第一個、最後一個
  function onKey(e: KeyboardEvent) {
    const i = RESULTS_TABS.indexOf(tab);
    const n = RESULTS_TABS.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    void app.setResultsTab(RESULTS_TABS[to]);
    tabEls[RESULTS_TABS[to]]?.focus();
  }
  // 「只看這 N 句」：到單位分頁，篩出低信心的句子，捲到清單
  async function onlyLow() {
    app.filter.low = true;
    await app.setResultsTab('units');
    document.querySelector('#sentence-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

<div class="results" id="step-results">
  {#if app.stale}
    <div class="notice stale"><p>講者與段落在分析後有更動，下面是舊的結果。</p><button class="btn small" type="button" data-rerun onclick={() => app.startAnalysis('restart')}>重新分析</button></div>
  {/if}
  {#if app.repliesStale}
    <div class="notice stale" id="results-replies-stale"><p>段落在回應分析之後改過了，下面的回應連結、討論點、回答判斷和追問還是用舊的段落做的。</p><button class="btn small" type="button" data-redo-replies disabled={app.analyzing} onclick={() => app.startAnalysis('replies')}>只重做回應分析</button></div>
  {/if}
  {#if app.partial}
    <div class="notice stale">
      <p>{#if app.labelsComplete}回應分析還沒完成：分類都做完了，下面是目前的部分結果。{:else}分析還沒完成：已分析 {app.labels.size} / {app.analysisExpected()} 句，下面是目前的部分結果。{/if}</p>
      <span class="row"><button class="btn small primary" type="button" data-continue onclick={() => app.startAnalysis('continue')}>接續分析</button><button class="btn small" type="button" data-restart onclick={() => app.startAnalysis('restart')}>從第 1 批重跑</button></span>
    </div>
  {/if}

  <div class="rtabs" role="tablist" aria-label="分析結果" id="results-tabs">
    {#each RESULTS_TABS as t (t)}
      <button type="button" role="tab" class="rtab" id="rtab-{t}" data-tab={t} aria-selected={tab === t} aria-controls="rpanel-{t}" tabindex={tab === t ? 0 : -1} bind:this={tabEls[t]} onkeydown={onKey} onclick={() => app.setResultsTab(t)}>
        {TAB_LABELS[t]}{#if t === 'points' && app.points}<span class="n" id="points-count">{pointCount}</span>{/if}
      </button>
    {/each}
  </div>

  <div role="tabpanel" id="rpanel-{tab}" aria-labelledby="rtab-{tab}" class="rpanel">
    {#if tab === 'stats'}
      <Stats sentences={app.sentences} labels={app.viewLabels} eff={app.eff} parentOf={app.parentOf} cands={app.cands} who={app.who} L={app.L} sections={app.sections} onSeek={(t) => app.seek(t)} />
      <Exchanges units={app.sentences} judgmentKeys={app.judgmentKeys} judgmentOf={app.judgmentOf} sections={app.sections} cands={app.cands} L={app.L} analyzed={app.hasExchanges} />
    {:else if tab === 'units'}
      {#if lowCount}
        <div class="notice" id="low-notice">
          <p>有 <strong>{lowCount} 句</strong>信心低於 {Math.round(low * 100)}%，建議複查。</p>
          <button class="btn" id="only-low" type="button" onclick={onlyLow}>只看這 {lowCount} 句</button>
        </div>
      {/if}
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
    {:else}
      <PointsTab />
    {/if}
  </div>
</div>
