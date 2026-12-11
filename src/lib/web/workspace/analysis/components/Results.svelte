<script lang="ts">
  import { getApp } from '../../../context.ts';
  import { RESULTS_TABS, type ResultsTab } from '../../../util.ts';
  import PointsTab from './PointsTab.svelte';
  import SentenceList from './SentenceList.svelte';
  import Stats from '../../../shared/components/Stats.svelte';
  const app = getApp();

  // 第 4 步的結果：提醒在上面，下面分三個分頁：統計（看）、單位（改每個單位的分類）、討論點（改哪些單位在談同一件事）。
  // 一次只顯示一個分頁；分頁記在網址的 ?tab=
  const TAB_LABELS: Record<ResultsTab, string> = { stats: '統計', units: '單位', points: '討論點' };
  let tab = $derived(app.resultsTab);
  let pointCount = $derived(app.results.points?.length ?? 0);
  let low = $derived(app.config?.lowConfidence ?? 0.5);
  let lowCount = $derived([...app.results.labels.values()].filter((l) => l.functionConfidence < low).length);
  let tabEls = $state<Record<string, HTMLButtonElement>>({});
  // 左右鍵換分頁（焦點跟著走），Home、End 到第一個、最後一個
  function onKey(e: KeyboardEvent) {
    const i = RESULTS_TABS.indexOf(tab);
    const n = RESULTS_TABS.length;
    const to =
      e.key === 'ArrowRight'
        ? (i + 1) % n
        : e.key === 'ArrowLeft'
          ? (i + n - 1) % n
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : -1;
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
  {#if app.results.partial}
    <div class="notice stale">
      <p>{#if app.results.labelsComplete}回應分析還沒完成：分類都做完了，下面是目前的部分結果。{:else}分析還沒完成：已分析 {app.results.labels.size} / {app.analysisExpected()} 句，下面是目前的部分結果。{/if}</p>
      <span class="row"><button class="btn small primary" type="button" data-continue onclick={() => app.jobs.analysis.start({ mode: 'continue' })}>接續分析</button><button class="btn small" type="button" data-restart onclick={() => app.jobs.analysis.start({ mode: 'restart' })}>從第 1 批重跑</button></span>
    </div>
  {/if}

  <div class="rtabs" role="tablist" aria-label="分析結果" id="results-tabs">
    {#each RESULTS_TABS as t (t)}
      <button type="button" role="tab" class="rtab" id="rtab-{t}" data-tab={t} aria-selected={tab === t} aria-controls="rpanel-{t}" tabindex={tab === t ? 0 : -1} bind:this={tabEls[t]} onkeydown={onKey} onclick={() => app.setResultsTab(t)}>
        {TAB_LABELS[t]}{#if t === 'points' && app.results.points}<span class="n" id="points-count">{pointCount}</span>{/if}
      </button>
    {/each}
  </div>

  <div role="tabpanel" id="rpanel-{tab}" aria-labelledby="rtab-{tab}" class="rpanel">
    {#if tab === 'stats'}
      <Stats analysis={app.analysis} onSeek={(t) => app.seek(t)} />
    {:else if tab === 'units'}
      {#if lowCount}
        <div class="notice" id="low-notice">
          <p>有 <strong>{lowCount} 句</strong>信心低於 {Math.round(low * 100)}%，建議複查。</p>
          <button class="btn" id="only-low" type="button" onclick={onlyLow}>只看這 {lowCount} 句</button>
        </div>
      {/if}
      <SentenceList
        sentences={app.results.sentences}
        labels={app.results.viewLabels}
        eff={app.results.eff}
        cands={app.cands}
        who={app.who}
        L={app.L}
        {low}
        editable
        bind:filter={app.filter}
        onSeek={(t) => app.seek(t)}
        onOverride={(id, fn) => app.results.setOverride(id, fn)}
        onEdit={(id, patch) => app.results.setEdit(id, patch)}
      />
    {:else}
      <PointsTab analysis={app.analysis} onSeek={(t) => app.seek(t)} onRedo={() => app.jobs.analysis.start({ mode: 'exchanges' })} busy={app.jobs.analysis.running} />
    {/if}
  </div>
</div>
