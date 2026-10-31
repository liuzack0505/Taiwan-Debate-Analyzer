<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../client/app.svelte.ts';
  import { findCueIndex, fmtTime, turns } from '../shared/segment.ts';
  import EditConfirm from './EditConfirm.svelte';
  import Player from './Player.svelte';
  import Transcript from './Transcript.svelte';
  import TurnMenu from './TurnMenu.svelte';

  // ---- 影片與逐字稿同步 ----
  let player = $state<Player>();
  let transcript = $state<Transcript>();
  let hasPlayer = $state(false); // 播放器可以同步（API 載好了）
  let current = $state(-1);
  let following = $state(true);
  let scrollNonce = $state(0);
  let unavailable = $state('');

  let videoId = $derived(app.source?.videoId);
  $effect(() => {
    void videoId;
    hasPlayer = false;
    current = -1;
    following = true;
    unavailable = '';
  });

  const onTime = (t: number) => {
    const i = findCueIndex(app.cues, t);
    if (i !== current) current = i;
  };
  function seekToCue(i: number) {
    if (!player?.ready()) return;
    following = true;
    player.seek(app.cues[i].start);
    current = i;
  }
  // 其他畫面（分析結果）按了時間會到這裡：跳到影片該處，並把那一句捲到中間
  async function showAt(t: number) {
    const i = findCueIndex(app.cues, t);
    if (i < 0) return;
    player?.seek(t);
    current = i;
    following = true;
    await tick();
    document.querySelector(`#transcript .line[data-i="${i}"]`)?.scrollIntoView({ block: 'center' });
  }
  $effect(() => {
    app.seek = (t: number) => {
      if (player?.seek(t) && videoId) document.querySelector('#player-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    return () => (app.seek = (t: number) => app.openAt(t));
  });
  $effect(() => {
    const t = app.pendingSeek;
    if (t === null || (videoId && !hasPlayer && !unavailable)) return; // 有影片就等播放器好了
    app.pendingSeek = null;
    void showAt(t);
  });

  // ---- 時間軸與各講者總時間 ----
  let ts = $derived(turns(app.cues, app.speakers, app.cues.map((c) => Boolean(c.trimmed))));
  let total = $derived(app.cues.at(-1)?.end || 1);
  let suggestedAt = $derived(new Set(app.turnMarks.filter((m) => m.suggested).map((m) => m.cue)));
  let time = $derived.by(() => {
    const out: Record<string, number> = {};
    for (const t of ts) out[t.speaker] = (out[t.speaker] || 0) + app.cues[t.to].end - app.cues[t.from].start;
    return out;
  });
  const skipWhy = (cue: { trimReason?: string } | undefined) => (cue?.trimReason && cue.trimReason !== '使用者標記略過' ? `：${cue.trimReason}` : '');
  async function jumpToTurn(from: number) {
    player?.seek(app.cues[from].start);
    await tick();
    transcript?.scrollToTurn(from);
  }

  let editable = $derived(app.canEditSpeakers);
  let spoke = $derived(new Set(app.speakers));
  let nSug = $derived(app.turnMarks.filter((m) => m.suggested).length);

  // ---- 候選人編輯 ----
  let form = $state<{ id: string | null; name: string; number: string | number } | null>(null);
  let nameInput = $state<HTMLInputElement>();
  async function editCand(id: string | null) {
    if (!editable) return;
    const c = app.candidates.find((x) => x.id === id);
    form = { id, name: c?.name ?? '', number: c?.number ?? '' };
    await tick();
    nameInput?.focus();
  }
  function saveCand(e: SubmitEvent) {
    e.preventDefault();
    if (!form) return;
    const name = form.name.trim().slice(0, 40);
    if (!name) return nameInput?.focus();
    const n = Number(form.number);
    const number = Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
    const id = form.id;
    form = null;
    app.saveCandidate(id, name, number);
  }
  function delCand() {
    const id = form?.id;
    form = null;
    if (id) app.deleteCandidate(id);
  }
  $effect(() => {
    if (!editable) form = null;
  });

  // ---- 換人選單 ----
  let menuAt = $state<{ i: number; anchor: HTMLElement } | null>(null);
</script>

<section class="step" id="step-speakers">
  <div class="step-head">
    <div>
      <p class="crumb" id="source-meta">{app.source?.title || ''}</p>
      <h1>發言者分段</h1>
    </div>
    <div class="row">
      <span class="status ok" class:error={app.saveError} id="save-status" role="status">{app.saveStatus}</span>
      {#if editable}
        <button class="btn" id="suggest" type="button" title="讀影片說明裡的時間表，建議每位候選人從哪一句開始" onclick={() => app.suggest()}>從影片說明產生建議</button>
        <button class="btn" id="rediscover" type="button" disabled={app.rediscovering} title="重新讀影片說明、重新找候選人並更新建議的換人點；你加的候選人和標的換人點都會保留" onclick={() => app.rediscover()}>重新找候選人</button>
      {/if}
    </div>
  </div>
  {#if app.split.state === 'idle' || app.split.state === 'error'}
    <div class="actions" style="margin-top: 20px"><button class="btn primary" id="resume" type="button" onclick={() => app.resume()}>從這一步繼續</button></div>
  {/if}
  {#if app.split.state === 'running' || app.split.state === 'error' || app.warning}
    <p class="pill-note" class:error={app.split.state === 'error'} class:busy={app.split.state === 'running'} id="split-status" role="status">{app.splitStatus}</p>
  {/if}
  <EditConfirm />

  <section class="card speaker-card" aria-label="候選人與發言時間軸">
    <div class="chips" id="cand-chips">
      {#each app.cands as c (c.id)}
        {#if editable}
          <button type="button" class="chip" class:silent={!spoke.has(c.id)} data-cand={c.id} title="改名、號次或刪除" onclick={() => editCand(c.id)}>
            <span class="b" style="--c:{c.color}">{c.short}</span>{c.name || c.label}<span class="t">{fmtTime(time[c.id] || 0)}</span>
          </button>
        {:else}
          <span class="chip" class:silent={!spoke.has(c.id)}><span class="b" style="--c:{c.color}">{c.short}</span>{c.name || c.label}<span class="t">{fmtTime(time[c.id] || 0)}</span></span>
        {/if}
      {/each}
      {#if editable && app.candidates.length < 12}
        <button type="button" class="chip add" data-cand="new" onclick={() => editCand(null)}>加入候選人</button>
      {/if}
    </div>
    {#if form}
      <form class="cand-form" id="cand-form" onsubmit={saveCand}>
        <label>姓名 <input id="cf-name" type="text" maxlength="40" autocomplete="off" bind:value={form.name} bind:this={nameInput} /></label>
        <label>號次（可不填） <input id="cf-number" type="number" min="1" max="99" bind:value={form.number} /></label>
        <button class="btn small primary" id="cf-save" type="submit">儲存</button>
        {#if form.id}<button class="btn small" id="cf-del" type="button" onclick={delCand}>刪除這位候選人</button>{/if}
        <button class="btn small" id="cf-cancel" type="button" onclick={() => (form = null)}>取消</button>
      </form>
    {/if}
    <div class="timeline" id="timeline" role="img" aria-label="發言時間軸">
      {#each ts as t (t.from)}
        {@const w = app.who(t.speaker)}
        {@const dur = Math.max(0.5, app.cues[t.to].end - app.cues[t.from].start)}
        <button
          type="button"
          class={[w.mod ? 'mod' : '', t.trimmed ? 'trim' : '', suggestedAt.has(t.from) ? 'suggested' : ''].join(' ').trim()}
          style="--c:{w.color};flex:{(dur / total) * 1000}"
          data-from={t.from}
          title="{w.label} {fmtTime(app.cues[t.from].start)}–{fmtTime(app.cues[t.to].end)}{t.trimmed ? `（略過${skipWhy(app.cues[t.from])}）` : ''}"
          onclick={() => jumpToTurn(t.from)}
          aria-label={w.label}
        ></button>
      {/each}
    </div>
    <div class="axis" aria-hidden="true">{#each [0, 1, 2, 3, 4, 5, 6] as k (k)}<span>{fmtTime((total * k) / 6)}</span>{/each}</div>
  </section>

  <div class="speaker-cols">
    <aside class="speaker-side">
      {#if videoId}
        <div id="player-wrap">
          <Player bind:this={player} {videoId} {onTime} onReady={() => (hasPlayer = true)} onUnavailable={(why) => (unavailable = why)} />
        </div>
      {/if}
      {#if editable}
        <div class="side-card" id="sug-bar">
          <h3>換人點</h3>
          <ul>
            <li><span class="solid"></span>實線：手動標記</li>
            <li><span class="dash"></span>虛線：建議換人點</li>
          </ul>
          <div class="acts">
            <button class="btn small primary" type="button" data-sug="confirm" disabled={!nSug} onclick={() => app.confirmSuggestions()}>全部確認</button>
            <button class="btn small" type="button" data-sug="clear" disabled={!nSug} onclick={() => app.clearSuggestions()}>全部清除</button>
          </div>
        </div>
      {/if}
    </aside>

    <section class="transcript-card" aria-label="逐字稿">
      <div class="tc-head">
        <span>逐字稿 · {app.cues.length} 段 · 點文字換人，點時間跳到影片</span>
        {#if hasPlayer && !following}
          <button class="btn" id="follow" type="button" onclick={() => ((following = true), scrollNonce++)}>跟隨播放</button>
        {/if}
      </div>
      <Transcript
        bind:this={transcript}
        cues={app.cues}
        speakers={app.speakers}
        turnMarks={app.turnMarks}
        punct={app.marks}
        who={app.who}
        {editable}
        {current}
        {following}
        {scrollNonce}
        onSeek={seekToCue}
        onPick={(i, anchor) => (menuAt = { i, anchor })}
        onRemove={(i) => app.removeMark(i)}
        onMove={(from, to) => app.moveMark(from, to)}
        onUserScroll={() => hasPlayer && (following = false)}
      />
    </section>
  </div>

  <div class="step-foot">
    <p id="analyze-info">{app.analyzeInfo.text}</p>
    <button class="btn primary big" id="analyze" type="button" disabled={!app.analyzeInfo.items || app.split.state !== 'ok' || app.analyzing} onclick={() => app.analyzeFromHere()}>開始分析</button>
  </div>
</section>

<TurnMenu
  at={menuAt}
  start={menuAt ? (app.cues[menuAt.i]?.start ?? 0) : 0}
  current={menuAt ? app.labelAt(menuAt.i) : ''}
  candidates={app.cands}
  onChoose={(i, speaker) => app.setMark(i, speaker)}
  onClose={() => (menuAt = null)}
/>
