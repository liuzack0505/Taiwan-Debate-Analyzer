<script lang="ts">
  import { fmtTime } from '../shared/segment.ts';
  import type { Label, Sentence } from '../shared/types.ts';
  import { FN, FN_VAR, type Who } from '../client/util.ts';
  import Badge from './Badge.svelte';

  // 統計：每位候選人的發言組成、誰攻擊誰、候選人檔案（政見與承諾、受到的質疑與回應）。
  // 只依傳進來的資料畫，不呼叫 API（唯讀網站也用這個元件）；時間按鈕只回報 onSeek
  let {
    sentences,
    labels,
    eff,
    links,
    cands,
    who,
    L,
    activeCand = null,
    onSeek = () => {},
  }: {
    sentences: Sentence[];
    labels: Map<string, Label>;
    eff: (id: string) => string | undefined;
    links: Map<string, string>;
    cands: Who[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    activeCand?: string | null;
    onSeek?: (t: number) => void;
  } = $props();

  let picked = $state<string | null>(null);
  let cur = $derived(cands.find((c) => c.id === (picked ?? activeCand)) ? (picked ?? activeCand) : cands[0]?.id);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  let sentById = $derived(new Map(sentences.map((s) => [s.id, s])));

  function stats(cid: string) {
    const mine = sentences.filter((s) => s.speaker === cid && labels.has(s.id));
    const n: Record<string, number> = Object.fromEntries(FN.map((f) => [f, 0]));
    let policy = 0;
    let character = 0;
    let evidence = 0;
    let promises = 0;
    for (const s of mine) {
      const l = labels.get(s.id)!;
      const f = eff(s.id)!;
      n[f] = (n[f] || 0) + 1;
      if (f !== 'other') {
        if (l.topic === 'policy') policy++;
        if (l.topic === 'character') character++;
        if (l.hasEvidence > 0.5) evidence++;
      }
      if (l.isPromise > 0.6) promises++;
    }
    return { total: mine.length, n, policy, character, evidence, promises, substantive: mine.length - n.other };
  }

  let targets = $derived([...cands.map((c) => c.id), 'other_actor']);
  const attackCount = (a: string, t: string) => sentences.filter((s) => s.speaker === a && eff(s.id) === 'attack' && labels.get(s.id)?.target === t).length;

  let mine = $derived(sentences.filter((s) => s.speaker === cur && labels.has(s.id)));
  let platform = $derived(
    mine.filter((s) => {
      const l = labels.get(s.id)!;
      return (eff(s.id) === 'acclaim' && l.topic === 'policy') || l.isPromise > 0.6;
    })
  );
  let attacksOn = $derived(sentences.filter((s) => eff(s.id) === 'attack' && labels.get(s.id)?.target === cur));
  let repliesTo = $derived.by(() => {
    const out = new Map<string, Sentence[]>();
    for (const [def, att] of links) {
      if (sentById.get(def)?.speaker !== cur || eff(def) !== 'defense') continue;
      if (!out.has(att)) out.set(att, []);
      out.get(att)!.push(sentById.get(def)!);
    }
    return out;
  });
  let unlinked = $derived(mine.filter((s) => eff(s.id) === 'defense' && !links.has(s.id)));
</script>

{#snippet quote(s: Sentence, by: string | null = null)}
  {@const l = labels.get(s.id)}
  <div class="quote" style="--k:{FN_VAR[eff(s.id) ?? 'other']}">
    <p>{s.display ?? s.text}</p>
    <div class="meta">
      <button class="ts" type="button" data-seek={s.start} onclick={() => onSeek(s.start)}>{fmtTime(s.start)}</button>{#if by}<Badge who={who(by)} />{/if}
      {#if (l?.isPromise ?? 0) > 0.6}<span class="pill">承諾</span>{/if}{#if (l?.hasEvidence ?? 0) > 0.5}<span class="pill">有具體證據</span>{/if}
    </div>
  </div>
{/snippet}

{#snippet reply(d: Sentence)}
  {@const t = labels.get(d.id)?.defenseType}
  <div class="reply"><span class="tag">{t && t !== 'not_defense' ? L('defense', t) : '回應'}</span>{d.text} <button class="ts" type="button" data-seek={d.start} onclick={() => onSeek(d.start)}>{fmtTime(d.start)}</button></div>
{/snippet}

<h3>每位候選人的發言組成</h3>
<div class="key">
  {#each FN as f (f)}<span><i style="--k:{FN_VAR[f]}"></i>{L('function', f)}</span>{/each}
</div>
<div class="comp" id="comp">
  {#each cands as c (c.id)}
    {@const st = stats(c.id)}
    <div class="comp-name"><Badge who={who(c.id)} /></div>
    <div class="stack" role="img" aria-label="{c.label}：{FN.map((f) => `${L('function', f)} ${st.n[f]} 句`).join('，')}">
      {#each FN.filter((f) => st.n[f]) as f (f)}
        <span class={f} style="--k:{FN_VAR[f]};flex:{st.n[f]}" title="{L('function', f)} {st.n[f]} 句">{L('function', f)} {pct(st.n[f], st.total)}%</span>
      {/each}
    </div>
    <div class="comp-meta">
      <span>共 {st.total} 句</span><span>{FN.map((f) => `${L('function', f)} ${st.n[f]}`).join('、')}</span>
      <span>實質發言中政策 {pct(st.policy, st.substantive)}%、人格 {pct(st.character, st.substantive)}%</span>
      <span>附具體證據 {pct(st.evidence, st.substantive)}%</span><span>承諾 {st.promises} 項</span>
    </div>
  {/each}
</div>

<h3>誰攻擊誰</h3>
<div class="scroll-x">
  <table class="matrix">
    <thead><tr><th>攻擊者 ＼ 對象</th>{#each cands as c (c.id)}<th><Badge who={who(c.id)} /></th>{/each}<th>非候選人</th></tr></thead>
    <tbody>
      {#each cands as a (a.id)}
        <tr>
          <th scope="row"><Badge who={who(a.id)} /></th>
          {#each targets as t (t)}
            {#if t === a.id}<td class="num">—</td>{:else}{@const n = attackCount(a.id, t)}<td class="num" class:hot={n}>{n}</td>{/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<h3>候選人檔案</h3>
<div class="ptabs">
  {#each cands as c (c.id)}<button type="button" data-cand={c.id} aria-pressed={c.id === cur} onclick={() => (picked = c.id)}><Badge who={who(c.id)} /></button>{/each}
</div>
<div class="profile">
  <div>
    <h4>政見與承諾（{platform.length}）</h4>
    {#each platform as s (s.id)}{@render quote(s)}{:else}<p class="empty">沒有分到這一類的句子。</p>{/each}
  </div>
  <div>
    <h4>受到的質疑與他的回應（{attacksOn.length}）</h4>
    {#each attacksOn as a (a.id)}
      {@render quote(a, a.speaker)}
      {#each repliesTo.get(a.id) || [] as d (d.id)}{@render reply(d)}{:else}<p class="noreply">沒有找到直接回應</p>{/each}
    {:else}<p class="empty">沒有其他候選人點名質疑他。</p>{/each}
    {#if unlinked.length}
      <h4 style="margin-top:20px">沒有配對到特定質疑的回應（{unlinked.length}）</h4>
      {#each unlinked as d (d.id)}{@render reply(d)}{/each}
    {/if}
  </div>
</div>
