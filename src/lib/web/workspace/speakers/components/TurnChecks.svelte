<script lang="ts">
  import { SECTION_LABELS } from '#lib/definition/label.ts';
  import { fmtTime } from '#lib/rule/segment.ts';
  import type { TurnOrderCheck } from '../utils/turn-order.ts';
  import type { Cue } from '#lib/definition/type/cue.ts';
  import type { Who } from '../../../util.ts';

  // 發言順序的提醒：主持人或媒體和候選人通常輪流發言，兩位候選人直接接著講的地方請使用者看一下。
  // 只是提醒：不擋下一步，「沒問題」只在這個畫面裡收起來（重新整理會再出現）
  let {
    checks,
    cues,
    who,
    onJump,
    onDismiss,
  }: {
    checks: TurnOrderCheck[];
    cues: Cue[];
    who: (id: string) => Who;
    onJump: (cue: number) => void;
    onDismiss: (cue: number) => void;
  } = $props();

  const text = (a: number, b: number) =>
    cues
      .slice(a, b)
      .map((c) => c.text.trim())
      .join('');
  const tail = (t: string, n: number) => (t.length > n ? `…${t.slice(-n)}` : t);
  const head = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const nameOf = (id: string) => who(id).name || who(id).label;
  // 這一輪到哪裡結束：下一個提醒或換人點前不知道，所以只取開頭的幾句
  const opening = (at: number) => text(at, Math.min(cues.length, at + 4));
</script>

{#if checks.length}
  <div class="turn-checks" id="turn-checks" role="region" aria-label="發言順序的提醒">
    <div class="tk-head">
      <strong>{checks.length} 處發言順序可能有誤</strong>
      <small class="muted">主持人或媒體和候選人通常輪流發言，這幾處是兩位候選人直接接著講。可能少了主持人的一輪、講者標錯，或兩輪其實是同一輪。</small>
    </div>
    <ul class="tk-list">
      {#each checks as c (c.at)}
        <li data-at={c.at}>
          <span class="tk-time">{fmtTime(cues[c.at]?.start ?? 0)}</span>
          <span class="tk-who">{nameOf(c.speakers[0])} → {nameOf(c.speakers[1])}{c.kind ? `（${SECTION_LABELS[c.kind]}）` : '（沒分類）'}</span>
          <span class="tk-text"><span class="muted">{tail(text(c.prev, c.at), 24)}</span> ┃ {head(opening(c.at), 28)}</span>
          <span class="tk-actions">
            <button class="btn small" type="button" data-look={c.at} onclick={() => onJump(c.at)}>看這裡</button>
            <button class="btn small" type="button" data-dismiss={c.at} title="這裡沒有問題：從清單收起來" onclick={() => onDismiss(c.at)}>沒問題</button>
          </span>
        </li>
      {/each}
    </ul>
  </div>
{/if}
