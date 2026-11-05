<script lang="ts">
  import { tick } from 'svelte';
  import Player from '#lib/components/Player.svelte';
  import { FN, FN_VAR } from '#lib/client/util.ts';
  import { fmtTime } from '#lib/shared/segment.ts';
  import type { View } from '../lib/adapt.ts';

  // 逐句分類（公開頁）：全寬的影片、整部影片的類別分布條和圖例、像提詞機一樣跟著影片捲動的單位（依類別上色），
  // 滑鼠移到（鍵盤選到、手機點一下）一個單位會跳出詳細資料的浮動卡片；單位在回應鏈裡時，卡片列出整條鏈（從第一個到最後一個），
  // 每一步都可以從那裡開始播放，看得到的鏈上單位也會標出來。只讀，沒有任何修改的控制項
  let { view, videoId = null }: { view: View; videoId?: string | null } = $props();

  let sentences = $derived(view.sentences);
  let player = $state<Player>();
  let box = $state<HTMLElement>(); // 捲動的區域
  let wrap = $state<HTMLElement>(); // 區域加上浮動卡片的外框
  let stage = $state<HTMLElement>();
  let card = $state<HTMLElement>();
  let current = $state(-1);
  let following = $state(true);
  let hover = $state<{ i: number; top: number; left: number } | null>(null);
  let hasPlayer = $state(false);

  const fnOf = (id: string) => view.labels.get(id)?.function ?? '';
  const KNOWN = new Set<string>(FN);
  const kind = (id: string) => (KNOWN.has(fnOf(id)) ? fnOf(id) : 'none'); // 主持人的句子沒有分類

  // 目前這句：開頭不晚於影片時間的最後一句（句子依時間排好）
  function indexAt(t: number): number {
    let lo = 0;
    let hi = sentences.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sentences[mid].start <= t) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  }
  const onTime = (t: number) => {
    const i = indexAt(t);
    if (i !== current) current = i;
  };

  // 跟隨播放：目前這句捲到框的正中間
  $effect(() => {
    const i = current;
    if (!following || i < 0 || !box) return;
    tick().then(() => {
      const row = box?.querySelector<HTMLElement>(`[data-row="${i}"]`);
      if (!row || !box) return;
      box.scrollTo({ top: row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2, behavior: 'smooth' });
    });
  });
  const userScroll = () => {
    if (hasPlayer) following = false;
  };
  const follow = () => {
    following = true;
    const i = current;
    if (i >= 0) box?.querySelector(`[data-row="${i}"]`)?.scrollIntoView({ block: 'center' });
  };

  // 影片跳到某一句開始播放（頁面上任何時間按鈕都走這裡）
  export function playAt(t: number) {
    stage?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    player?.seek(t);
    following = true;
    const i = indexAt(t);
    if (i >= 0) current = i;
  }

  // 整部影片的類別分布：相鄰同一類別的句子併成一段，長度是句子的時間
  let bar = $derived.by(() => {
    const out: { w: number; k: string }[] = [];
    for (const s of sentences) {
      const k = kind(s.id);
      const w = Math.max(0.5, s.end - s.start);
      if (out.length && out.at(-1)!.k === k) out.at(-1)!.w += w;
      else out.push({ w, k });
    }
    return out;
  });

  // 浮動卡片：開在那一句的右邊；不蓋住目前這一句（和目前這句在同一段高度時，移到它的上面或下面）
  function open(i: number, el: HTMLElement) {
    if (!wrap) return void (hover = { i, top: 0, left: 0 });
    const w = wrap.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const ch = card?.offsetHeight || 220;
    const cw = card?.offsetWidth || 340;
    let top = Math.max(8, Math.min(r.top - w.top - 8, w.height - ch - 8));
    const cur = current >= 0 && current !== i ? box?.querySelector<HTMLElement>(`[data-row="${current}"]`)?.getBoundingClientRect() : null;
    const left = Math.min(Math.max(r.right - w.left + 16, 16), w.width - cw - 16);
    if (cur && left < cur.right - w.left && top < cur.bottom - w.top && top + ch > cur.top - w.top) top = r.top < cur.top ? Math.max(8, cur.top - w.top - ch - 8) : Math.min(w.height - ch - 8, cur.bottom - w.top + 8);
    hover = { i, top, left };
  }
  const close = () => (hover = null);

  const nameOf = (id: string) => (id === 'mod' ? '主持人' : id === 'other_actor' ? '非候選人' : view.who(id).name || view.who(id).label);
  let hs = $derived(hover ? sentences[hover.i] : null);
  let hl = $derived(hs ? view.labels.get(hs.id) : undefined);
  let facts = $derived.by(() => {
    if (!hs) return [];
    const l = hl;
    const out: { k: string; v: string }[] = [{ k: '講者', v: nameOf(hs.speaker) }];
    if (l) {
      if (l.topic && l.topic !== 'none') out.push({ k: '主題', v: view.L('topic', l.topic) });
      if ((l.function === 'attack' || l.function === 'defense') && l.target && l.target !== 'none') out.push({ k: l.function === 'attack' ? '攻擊對象' : '回應對象', v: nameOf(l.target) });
      if (l.function === 'defense' && l.defenseType && l.defenseType !== 'not_defense') out.push({ k: '防禦方式', v: view.L('defense', l.defenseType) });
    }
    if (l?.speechAct === 'question' || (!l && view.hasExchanges && /[？?]/.test(hs.text))) out.push({ k: '句型', v: '提問' });
    for (const j of answersOf(hs.id)) out.push({ k: `${j.name}的回答`, v: j.text });
    return out;
  });
  // 一個問題對每位候選人的判斷：「有回答」「隱含回答」或「沒有回答・方式」
  function answersOf(id: string): { name: string; text: string }[] {
    return view.judgmentKeys
      .filter((k) => k.startsWith(`${id}:`))
      .map((k) => {
        const j = view.judgmentOf(k)!;
        return { name: nameOf(k.split(':')[1]), text: `${view.L('answered', j.answered)}${j.nonReply ? `・${view.L('nonReply', j.nonReply)}` : ''}` };
      });
  }
  // 卡片上的回應鏈（整條）；鏈上的單位在提詞機裡標出來
  let hchain = $derived(hs ? view.chainOf(hs.id) : null);
  let inChain = $derived(new Set(hchain?.ids ?? []));
  const byId = $derived(new Map(sentences.map((s) => [s.id, s])));
  const short = (t: string, n = 60) => (t.length > n ? `${t.slice(0, n)}…` : t);
  // 手機：點一下打開卡片，點卡片和單位以外的地方關掉
  function outside(e: PointerEvent) {
    if (!hover) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('#hover-card') || t?.closest('.psent')) return;
    close();
  }
  const fade = (i: number) => (current < 0 ? 'd1' : `d${Math.min(Math.abs(i - current), 3)}`);
</script>

<svelte:window onpointerdown={outside} />

<section class="sec" id="sentence-stage" aria-labelledby="h-stage" bind:this={stage}>
  <h2 id="h-stage">逐句分類</h2>

  {#if videoId}
    <div class="stage-video" id="stage-video"><Player bind:this={player} {videoId} {onTime} onReady={() => (hasPlayer = true)} /></div>
  {/if}

  <div class="stage-bar">
    <div class="cat-bar" role="img" aria-label="全片的句子類別分布">
      {#each bar as b, i (i)}<span style="flex-grow:{b.w};background:{b.k === 'none' ? 'var(--rule)' : FN_VAR[b.k]}"></span>{/each}
    </div>
    <div class="legend-row">
      {#each FN as f (f)}<span class="lg"><i style="background:{FN_VAR[f]}"></i>{view.L('function', f)}</span>{/each}
      {#if hasPlayer}<button class="fpill" id="follow" type="button" aria-pressed={following} onclick={follow}>跟隨播放</button>{/if}
    </div>
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="prompter" bind:this={wrap} onmouseleave={close}>
    <div class="fade top"></div>
    <div class="fade bottom"></div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pscroll" id="prompter" bind:this={box} onwheel={userScroll} ontouchmove={userScroll}>
      {#each sentences as s, i (s.id)}
        {@const k = kind(s.id)}
        <div class="prow {fade(i)}" class:current={i === current} class:in-chain={inChain.has(s.id)} data-row={i} data-kind={k}>
          <span class="pwho"><i class="dot" style="--c:{view.who(s.speaker).color}"></i>{s.speaker === 'mod' ? '主持人' : view.who(s.speaker).name || view.who(s.speaker).label}</span>
          <button class="ts" type="button" data-seek={s.start} onclick={() => playAt(s.start)}>{fmtTime(s.start)}</button>
          <button
            class="psent sent {k}"
            type="button"
            data-sentence={s.id}
            onclick={() => playAt(s.start)}
            onmouseenter={(e) => open(i, e.currentTarget)}
            onpointerup={(e) => e.pointerType === 'touch' && open(i, e.currentTarget)}
            onfocus={(e) => open(i, e.currentTarget)}
            onblur={(e) => !card?.contains(e.relatedTarget as Node | null) && close()}>{s.display ?? s.text}</button
          >
        </div>
      {/each}
    </div>
    {#if hover && hs}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="hovercard" id="hover-card" role="tooltip" bind:this={card} style="top:{hover.top}px;left:{hover.left}px" onfocusout={(e) => !(e.relatedTarget as HTMLElement | null)?.closest('.psent') && close()}>
        <div class="hc-head">
          {#if kind(hs.id) !== 'none'}<span class="hc-cat sent {kind(hs.id)}"><i style="background:{FN_VAR[kind(hs.id)]}"></i>{view.L('function', kind(hs.id))}</span>{:else}<span></span>{/if}
          <span class="hc-time">{fmtTime(hs.start)}–{fmtTime(hs.end)}</span>
        </div>
        <dl>{#each facts as f (f.k)}<dt>{f.k}</dt><dd>{f.v}</dd>{/each}</dl>
        <button class="link" type="button" id="hc-play" onclick={() => playAt(hs.start)}>從這一句開始播放</button>
        {#if hchain}
          <div class="hc-chain" id="hc-chain">
            <p class="hc-chain-title">回應鏈（{hchain.ids.length} 段）</p>
            <ol>
              {#each hchain.ids as id (id)}
                {@const u = byId.get(id)!}
                {@const fu = view.followUpOf(id)}
                <li data-step={id} aria-current={id === hs.id ? 'true' : undefined}>
                  <span class="hc-who">{nameOf(u.speaker)}</span>
                  <button class="ts" type="button" data-chain-seek={u.start} onclick={() => playAt(u.start)}>{fmtTime(u.start)}</button>
                  <span class="hc-step-text">{short(u.text)}</span>
                  {#each answersOf(id) as a (a.name)}<small class="hc-step-tag">{a.name}：{a.text}</small>{/each}
                  {#if fu}<small class="hc-step-tag">追問：{view.L('followUp', fu)}</small>{/if}
                </li>
              {/each}
            </ol>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</section>
