<script lang="ts">
  import { fmtTime } from '#lib/rule/segment.ts';
  import type { AttackItem } from '../utils/attacks.ts';
  import type { AnalysisView } from '../utils/analysis-view.ts';
  import { stepIndex } from '../utils/selection.ts';
  import type { Who } from '../../util.ts';
  import Badge from './Badge.svelte';

  // 矩陣某一格的詳細內容：這一格的攻擊一次看一句，附上對方的回應。只依傳進來的資料畫，不呼叫 API；
  // 時間按鈕只回報 onSeek，換上一句／下一句不會動影片；沒給 onSeek 時間就只是文字
  let {
    attacker = null,
    target = null,
    items = [],
    index = 0,
    analysis,
    onIndex,
    onSeek,
  }: {
    attacker?: Who | null;
    target?: { label: string; who?: Who } | null;
    items?: AttackItem[];
    index?: number;
    analysis: AnalysisView;
    onIndex: (i: number) => void;
    onSeek?: (t: number) => void;
  } = $props();
  const who = (id: string) => analysis.who(id);
  const eff = (id: string) => analysis.eff(id);
  const L = (kind: string, key: string) => analysis.L(kind, key);

  let item = $derived(items[index]);
  // 上一句／下一句停在兩端（探索頁的面板是一個圈）
  const go = (by: number) => {
    const i = stepIndex(index, by, items.length, 'stop');
    if (i !== index) onIndex(i);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
    else return;
    e.preventDefault();
  };
  // 回應的類別（任何類別都可能是回應），防禦再加上防禦方式：「防禦・否認」
  const how = (id: string) => {
    const fn = eff(id);
    const t = analysis.labels.get(id)?.defenseType;
    return fn === 'defense' && t && t !== 'not_defense'
      ? `${L('function', fn)}・${L('defense', t)}`
      : fn
        ? L('function', fn)
        : '';
  };
</script>

{#snippet time(t: number)}
  {#if onSeek}<button class="ts" type="button" data-seek={t} onclick={() => onSeek(t)}>{fmtTime(t)}</button>{:else}<span class="ts" data-time={t}>{fmtTime(t)}</span>{/if}
{/snippet}

<!-- 左右鍵換上一句／下一句：鍵盤事件要掛在整個面板上（面板裡的按鈕才有焦點） -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside class="attack-panel" id="attack-details" aria-label="攻擊與回應的詳細內容" aria-live="polite" tabindex="-1" onkeydown={key}>
  {#if !attacker || !target || !item}
    <p class="empty" id="attack-empty">沒有找到任何攻擊。</p>
  {:else}
    <div class="ap-head">
      <h3><Badge who={attacker} variant="dot" /> <span class="arrow" aria-hidden="true">→</span> {#if target.who}<Badge who={target.who} variant="dot" />{:else}{target.label}{/if}</h3>
      <span class="ap-count">{items.length} 次攻擊</span>
    </div>
    <div class="ap-pager">
      <button type="button" id="atk-prev" aria-label="上一組" disabled={index <= 0} onclick={() => go(-1)}>
        <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 3L5 7l4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <span id="atk-index">{index + 1} / {items.length}</span>
      <button type="button" id="atk-next" aria-label="下一組" disabled={index >= items.length - 1} onclick={() => go(1)}>
        <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    </div>
    <div class="ap-pair">
      <div class="ap-line">
        {@render time(item.attack.start)}
        <span class="sent attack">{item.attack.text}</span>
      </div>
      {#each item.replies as d (d.id)}
        <div class="ap-reply">
          <span class="ap-who"><i></i>{who(d.speaker).name || who(d.speaker).label}的回應{#if how(d.id)}（{how(d.id)}）{/if}</span>
          <div class="ap-line">
            {@render time(d.start)}
            <span class="sent {eff(d.id) ?? 'other'}">{d.text}</span>
          </div>
        </div>
      {:else}
        <p class="noreply" id="atk-noreply">沒有找到回應這句話的發言。</p>
      {/each}
    </div>
  {/if}
</aside>
