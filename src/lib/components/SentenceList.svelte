<script lang="ts">
  import { fmtTime } from '../shared/segment.ts';
  import type { Label, RecheckField, Sentence } from '../shared/types.ts';
  import { FN, FN_VAR, type Who } from '../client/util.ts';
  import { DEFENSE_OPTIONS, HOST, NO_TARGET, OTHER_ACTOR, SPEECH_ACT_OPTIONS, TOPIC_OPTIONS, type LabelEdit } from '../shared/label-edits.ts';
  import Badge from './Badge.svelte';

  const RECHECK_NAMES: Record<RecheckField, string> = { function: '類別', topic: '主題', target: '對象', defenseType: '防禦方式', speechAct: '提問／陳述' };

  // 發言清單：一列是一個單位（窄的畫面一列是一張卡片：時間、講者、類別一行，發言全寬在下面，其他欄位前面寫欄名，見 app.css 的 .sent-table）。可以依候選人、類別、低信心篩選，一次顯示一部分（顯示更多）。
  // 每列有類別、依類別而定的細項（自我宣揚＝主題、攻擊＝攻擊對象、防禦＝防禦方式、其他＝空）和言語行為（提問、陳述、其他；
  // 沒有值時顯示未分析）。editable 時這些都是下拉選單，
  // 可以手動修改（類別 onOverride、其他 onEdit）；唯讀時只顯示。不呼叫 API
  let {
    sentences,
    labels,
    eff,
    cands,
    who,
    L,
    low = 0.5,
    editable = false,
    filter = $bindable({ cand: 'all', fn: 'all', low: false }),
    pageSize = 20,
    onSeek = () => {},
    onOverride = () => {},
    onEdit = () => {},
  }: {
    sentences: Sentence[];
    labels: Map<string, Label>;
    eff: (id: string) => string | undefined;
    cands: Who[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    low?: number;
    editable?: boolean;
    filter?: { cand: string; fn: string; low: boolean };
    pageSize?: number;
    onSeek?: (t: number) => void;
    onOverride?: (id: string, fn: string) => void;
    onEdit?: (id: string, patch: LabelEdit) => void;
  } = $props();

  type Opt = { value: string; label: string };
  // 這一句的細項控制項：依有效類別決定是哪一種；模型給了、但選項裡沒有的值（例如對象是主持人）也列出來並保留；
  // 值不屬於這個類別（例如防禦句的防禦方式是「非防禦」）就顯示「未選」
  function detail(id: string, fn: string): { kind: 'topic' | 'target' | 'defenseType'; value: string; options: Opt[]; name: string } | null {
    const l = labels.get(id);
    if (!l) return null;
    const pick = (value: string, options: Opt[]) => ({ value: options.some((o) => o.value === value) ? value : '' });
    const withExtra = (value: string, options: Opt[], label: string): Opt[] => (value && value !== 'not_defense' && !options.some((o) => o.value === value) ? [...options, { value, label }] : options);
    if (fn === 'acclaim') {
      const options = withExtra(l.topic, TOPIC_OPTIONS.map((v) => ({ value: v, label: L('topic', v) })), L('topic', l.topic));
      return { kind: 'topic', value: pick(l.topic, options).value, options, name: '主題' };
    }
    if (fn === 'attack') {
      const base = [...cands.map((c) => ({ value: c.id, label: c.name || c.label })), { value: NO_TARGET, label: '無' }];
      const extra = l.target === OTHER_ACTOR ? '非候選人' : l.target === HOST ? '主持人' : l.target;
      const options = withExtra(l.target, base, extra);
      return { kind: 'target', value: pick(l.target, options).value, options, name: '攻擊對象' };
    }
    if (fn === 'defense') {
      const options = withExtra(l.defenseType, DEFENSE_OPTIONS.map((v) => ({ value: v, label: L('defense', v) })), L('defense', l.defenseType));
      return { kind: 'defenseType', value: pick(l.defenseType, options).value, options, name: '防禦方式' };
    }
    return null;
  }

  let extra = $state(0); // 按了幾次「顯示更多」之後多顯示的句數
  let shown = $derived(pageSize + extra);
  let rows = $derived(
    sentences
      .filter((s) => labels.has(s.id))
      .filter((s) => (filter.cand === 'all' || s.speaker === filter.cand) && (filter.fn === 'all' || eff(s.id) === filter.fn))
      .filter((s) => !filter.low || labels.get(s.id)!.functionConfidence < low)
  );
  // 換了篩選就從頭顯示
  $effect(() => {
    void [filter.cand, filter.fn, filter.low];
    extra = 0;
  });
</script>

<section class="sec" id="sentence-section" aria-labelledby="h-list">
  <h2 id="h-list">發言清單</h2>
  <div class="list-card">
    <div class="filters">
      <div class="group">
        <span>候選人</span>
        <button class="fpill" type="button" data-filter-cand="all" aria-pressed={filter.cand === 'all'} onclick={() => (filter.cand = 'all')}>全部</button>
        {#each cands as c (c.id)}<button class="fpill" type="button" data-filter-cand={c.id} aria-pressed={filter.cand === c.id} onclick={() => (filter.cand = c.id)}>{c.name || c.label}</button>{/each}
      </div>
      <div class="group">
        <span>類別</span>
        <button class="fpill" type="button" data-filter-fn="all" aria-pressed={filter.fn === 'all'} onclick={() => (filter.fn = 'all')}>全部</button>
        {#each FN as x (x)}<button class="fpill" type="button" data-filter-fn={x} aria-pressed={filter.fn === x} onclick={() => (filter.fn = x)}>{L('function', x)}</button>{/each}
      </div>
      <label><input type="checkbox" data-filter="low" bind:checked={filter.low} />只看信心低於 {Math.round(low * 100)}% 的句子</label>
    </div>
    <div class="scroll-x">
      <table class="sent-table" id="sentence-list">
        <thead><tr><th scope="col">時間</th><th scope="col">講者</th><th scope="col">發言</th><th scope="col">類別</th><th scope="col">細項</th><th scope="col">提問／陳述</th><th scope="col">信心</th></tr></thead>
        <tbody>
          {#each rows.slice(0, shown) as s (s.id)}
            {@const conf = labels.get(s.id)!.functionConfidence}
            {@const fn = eff(s.id) ?? 'other'}
            {@const d = detail(s.id, fn)}
            {@const act = labels.get(s.id)!.speechAct ?? ''}
            {@const lab = labels.get(s.id)!}
            {@const changed = (Object.entries(lab.recheck ?? {}) as [RecheckField, string][]).filter(([f, was]) => lab[f] !== was)}
            <tr data-sentence={s.id} class:low={conf < low}>
              <td class="time-cell" data-label="時間"><button class="ts" type="button" data-seek={s.start} onclick={() => onSeek(s.start)}>{fmtTime(s.start)}</button></td>
              <td class="who-cell" data-label="講者"><Badge who={who(s.speaker)} variant="dot" /></td>
              <td class="text-cell" data-label="發言">{s.text}</td>
              <td class="cat-cell" data-label="類別">
                <span class="fn-pill" style="--k:{FN_VAR[fn]}">
                  <i></i>
                  {#if editable}
                    <select class="fn-select" data-override={s.id} aria-label="修正分類" value={fn} onchange={(e) => onOverride(s.id, e.currentTarget.value)}>
                      {#each FN as x (x)}<option value={x}>{L('function', x)}</option>{/each}
                    </select>
                  {:else}{L('function', fn)}{/if}
                </span>
              </td>
              <td class="detail-cell" data-label="細項">
                {#if !d}<span class="none-mark">—</span>
                {:else if editable}
                  <select class="mini-select" data-detail={d.kind} data-sentence-detail={s.id} aria-label={d.name} value={d.value} onchange={(e) => onEdit(s.id, { [d.kind]: e.currentTarget.value })}>
                    {#if !d.value}<option value="" disabled hidden>未選</option>{/if}
                    {#each d.options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
                  </select>
                {:else}{d.options.find((o) => o.value === d.value)?.label ?? '未選'}{/if}
              </td>
              <td class="act-cell" data-label="提問／陳述">
                {#if editable}
                  <select class="mini-select" data-speech-act={s.id} aria-label="提問或陳述" value={act} onchange={(e) => onEdit(s.id, { speechAct: e.currentTarget.value })}>
                    {#if !act}<option value="" disabled hidden>未分析</option>{/if}
                    {#each SPEECH_ACT_OPTIONS as x (x)}<option value={x}>{L('speechAct', x)}</option>{/each}
                  </select>
                {:else}{act ? L('speechAct', act) : '未分析'}{/if}
              </td>
              <td class="conf" data-label="信心"><b>{Math.round(conf * 100)}%</b>{#if conf < low}<small>建議複查</small>{/if}{#if changed.length}<small class="rechecked" data-rechecked={s.id}>Haiku 重選：{changed.map(([f]) => RECHECK_NAMES[f]).join('、')}{#if lab.recheck?.function !== undefined && lab.recheck.function !== lab.function}（Jev：{L('function', lab.recheck.function)} {Math.round(conf * 100)}%）{/if}</small>{/if}</td>
            </tr>
          {:else}
            <tr><td colspan="7" class="empty">沒有符合條件的句子。</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <div class="list-foot">
      <span id="sentence-count">顯示 {Math.min(shown, rows.length)} / {rows.length} 句</span>
      {#if shown < rows.length}<button class="btn small" id="sentence-more" type="button" onclick={() => (extra += pageSize)}>顯示更多</button>{/if}
    </div>
  </div>
</section>
