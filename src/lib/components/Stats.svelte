<script lang="ts">
  import { attackPairs } from '../shared/attacks.ts';
  import type { Label, Sentence } from '../shared/types.ts';
  import { FN, FN_VAR, type Who } from '../client/util.ts';
  import AttackDetails from './AttackDetails.svelte';
  import Badge from './Badge.svelte';

  // 統計：每位候選人的發言組成、誰攻擊誰（點格子看攻擊和回應）。
  // 只依傳進來的資料畫，不呼叫 API（唯讀網站也用這個元件）；時間按鈕只回報 onSeek
  let {
    sentences,
    labels,
    eff,
    links,
    cands,
    who,
    L,
    onSeek = () => {},
    intro = '',
  }: {
    sentences: Sentence[];
    labels: Map<string, Label>;
    eff: (id: string) => string | undefined;
    links: Map<string, string>;
    cands: Who[];
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    onSeek?: (t: number) => void;
    intro?: string; // 「發言組成」標題下的一行說明（公開頁用）
  } = $props();

  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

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
  const pairsOf = (a: string, t: string) => attackPairs({ sentences, labels, eff, links, attacker: a, target: t });
  const attackCount = (a: string, t: string) => pairsOf(a, t).length;

  // 選到的格子（攻擊者、對象）。沒選、或那一格已經沒有攻擊（手動改了類別）就用第一個有攻擊的格子；一格也沒有就是 null
  let picked = $state<{ a: string; t: string } | null>(null);
  let atkIndex = $state(0);
  let firstCell = $derived.by(() => {
    for (const a of cands) for (const t of targets) if (t !== a.id && attackCount(a.id, t)) return { a: a.id, t };
    return null;
  });
  let cell = $derived(picked && attackCount(picked.a, picked.t) ? picked : firstCell);
  let pairItems = $derived(cell ? pairsOf(cell.a, cell.t) : []);
  let atkAt = $derived(Math.min(atkIndex, Math.max(0, pairItems.length - 1)));
  const pickCell = (a: string, t: string) => {
    picked = { a, t };
    atkIndex = 0;
  };
  let targetInfo = $derived(cell ? (cell.t === 'other_actor' ? { label: '非候選人' } : { label: who(cell.t).label, who: who(cell.t) }) : null);
</script>

<section class="sec" aria-labelledby="h-overview">
  <h2 id="h-overview">發言組成</h2>
  {#if intro}<p class="intro">{intro}</p>{/if}
  <div class="comp" id="comp">
    {#each cands as c (c.id)}
      {@const st = stats(c.id)}
      <article class="comp-card">
        <div class="comp-name"><Badge who={who(c.id)} /><span class="comp-total">共 {st.total} 句</span></div>
        <div class="stack" role="img" aria-label="{c.label}：{FN.map((f) => `${L('function', f)} ${st.n[f]} 句`).join('，')}">
          {#each FN.filter((f) => st.n[f]) as f (f)}
            <span style="--k:{FN_VAR[f]};flex:{st.n[f]}" title="{L('function', f)} {st.n[f]} 句"></span>
          {/each}
        </div>
        <div class="comp-legend">
          {#each FN as f (f)}
            <div><i style="--k:{FN_VAR[f]}"></i><span>{L('function', f)}</span><b>{pct(st.n[f], st.total)}%</b></div>
          {/each}
        </div>
        <div class="comp-meta">
          <div><span>實質發言中談政策的比例</span><b>{pct(st.policy, st.substantive)}%</b></div>
          <div><span>附具體證據的句子</span><b>{pct(st.evidence, st.substantive)}%</b></div>
          <div><span>承諾</span><b>{st.promises} 項</b></div>
        </div>
      </article>
    {/each}
  </div>
</section>

<section class="sec" aria-labelledby="h-matrix">
  <h2 id="h-matrix">攻擊誰</h2>
  <div class="matrix-wrap">
    <div class="matrix-main">
      <div class="matrix-box">
        <table class="matrix">
          <thead><tr><th scope="col">攻擊者 ＼ 對象</th>{#each cands as c (c.id)}<th scope="col">{c.name || c.label}</th>{/each}<th scope="col">非候選人</th></tr></thead>
          <tbody>
            {#each cands as a (a.id)}
              <tr>
                <th scope="row"><Badge who={who(a.id)} variant="dot" /></th>
                {#each targets as t (t)}
                  {#if t === a.id}<td><span class="cell dash">—</span></td>
                  {:else}
                    {@const n = attackCount(a.id, t)}
                    <td>
                      {#if n}
                        <button type="button" class="cell" data-cell="{a.id}:{t}" aria-pressed={cell?.a === a.id && cell?.t === t} style="--n:{Math.min(n, 4)}" onclick={() => pickCell(a.id, t)}>{n}</button>
                      {:else}<span class="cell zero">0</span>{/if}
                    </td>
                  {/if}
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="matrix-note">「非候選人」是政黨、政府或其他不在名單上的對象。</p>
    </div>
    <AttackDetails attacker={cell ? who(cell.a) : null} target={targetInfo} items={pairItems} index={atkAt} {who} {labels} {L} onIndex={(i) => (atkIndex = i)} {onSeek} />
  </div>
</section>
