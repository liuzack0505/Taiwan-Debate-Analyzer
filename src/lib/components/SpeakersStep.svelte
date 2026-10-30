<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../client/app.svelte.ts';
  import { VIA_LABEL } from '../client/util.ts';
  import { findCueIndex, fmtTime, MOD, OTHER, SKIP, turns } from '../shared/segment.ts';
  import Badge from './Badge.svelte';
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
  // 結果裡的時間：跳到影片該處，並把播放器捲進畫面
  $effect(() => {
    app.seek = (t: number) => {
      if (player?.seek(t) && videoId) document.querySelector('#player-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    return () => (app.seek = () => {});
  });

  let meta = $derived(
    [
      app.source?.title,
      (app.source?.via ? VIA_LABEL[app.source.via] : null) ??
        (app.source?.lang && `字幕語言 ${app.source.lang}${app.source.auto ? '（自動字幕）' : app.source.auto === false ? '（上傳字幕）' : ''}`),
      `${app.cues.length} 段`,
    ]
      .filter(Boolean)
      .join('，') + (unavailable ? `（影片同步無法使用：${unavailable}）` : '')
  );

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

  // ---- 說明文字 ----
  let editable = $derived(app.canEditSpeakers);
  let assignHint = $derived(
    !editable
      ? ''
      : !app.candidates.length
        ? '先按下面的「＋ 加入候選人」，再標記每個人從哪一句開始說話。'
        : app.turnMarks.some((m) => m.speaker !== MOD && m.speaker !== OTHER && m.speaker !== SKIP)
          ? '點一句的文字，選這一句開始是誰在說話（放一個換人點）：前面的句子不變，那個人說到下一個換人點。點每一段上方的標題可以取消那個換人點，把標題拖到另一句可以移動換人點；點時間可以跳到影片該處。虛線的是影片說明建議的。'
          : '點一句的文字，選這一句開始是誰在說話（放一個換人點），一直到下一個換人點；點每一段上方的標題可以取消換人點。'
  );
  let spoke = $derived(new Set(app.speakers));
  let trimmed = $derived((app.segments || []).filter((g) => g.trimmed));
  let trimNote = $derived.by(() => {
    if (!trimmed.length) return '';
    const secs = trimmed.reduce((n, g) => n + Math.max(0, g.time.end - g.time.start), 0);
    return `略過 ${trimmed.length} 段，共 ${fmtTime(secs)}（${[...new Set(trimmed.map((g) => g.reason))].filter(Boolean).join('、')}）。內容仍保留並以灰底標示，分析時會跳過。`;
  });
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
  <div class="step-num" aria-hidden="true">2</div>
  <div class="step-body">
    <h2>誰在說話</h2>
    <p class="hint" id="source-meta">{meta}</p>
    <div class="timeline" id="timeline" aria-label="發言時間軸">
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
    <div class="legend" id="speaker-legend">
      {#each [MOD, ...app.cands.map((c) => c.id), ...(time.other ? ['other'] : [])] as id (id)}
        <span><Badge who={app.who(id)} /> {fmtTime(time[id] || 0)}</span>
      {/each}
    </div>
    <div class="cand-chips" id="cand-chips" aria-label="候選人">
      {#each app.cands as c (c.id)}
        {#if editable}
          <button type="button" class="chip" class:silent={!spoke.has(c.id)} data-cand={c.id} title="改名、號次或刪除" onclick={() => editCand(c.id)}
            ><Badge who={app.who(c.id)} />{spoke.has(c.id) ? '' : '（還沒標記發言）'} ✎</button
          >
        {:else}
          <span class="chip" class:silent={!spoke.has(c.id)}><Badge who={app.who(c.id)} />{spoke.has(c.id) ? '' : '（沒找到發言）'}</span>
        {/if}
      {/each}
      {#if editable && app.candidates.length < 12}
        <button type="button" class="chip add" data-cand="new" onclick={() => editCand(null)}>＋ 加入候選人</button>
      {/if}
    </div>
    {#if form}
      <form class="cand-form" id="cand-form" onsubmit={saveCand}>
        <label>姓名 <input id="cf-name" type="text" maxlength="40" autocomplete="off" bind:value={form.name} bind:this={nameInput} /></label>
        <label>號次（可不填） <input id="cf-number" type="number" min="1" max="99" bind:value={form.number} /></label>
        <button class="btn small primary" id="cf-save" type="submit">儲存</button>
        {#if form.id}<button class="btn small ghost" id="cf-del" type="button" onclick={delCand}>刪除這位候選人</button>{/if}
        <button class="btn small ghost" id="cf-cancel" type="button" onclick={() => (form = null)}>取消</button>
      </form>
    {/if}
    {#if trimNote}<p class="hint trim-note" id="trim-note">{trimNote}</p>{/if}
    <p class="status" class:error={app.split.state === 'error'} id="split-status" role="status">{app.splitStatus}</p>
    <p class="hint" id="assign-hint">{assignHint}</p>
    <p class="hint" id="split-note">
      {app.fixedSpeakers ? '' : '找候選人時，影片標題、說明和逐字稿開頭會送到 OpenRouter 及其模型供應商（免費模型的供應商可能保留這些文字）；講者標記只在這台電腦上處理，不會送出。'}
    </p>
    {#if app.corrections.length}
      <ul class="corrections" id="corrections">
        <li>已校正候選人姓名（舊的紀錄）：</li>
        {#each app.corrections as c, k (k)}<li><b>{c.from}</b> → <b>{c.to}</b>（{c.count} 處）</li>{/each}
      </ul>
    {/if}
    {#if editable && nSug}
      <div class="sug-bar" id="sug-bar">
        <span id="sug-text">{nSug} 個換人點來自影片說明（虛線標示），還沒確認。</span>
        <button class="btn small primary" type="button" data-sug="confirm" onclick={() => app.confirmSuggestions()}>全部確認</button>
        <button class="btn small ghost" type="button" data-sug="clear" onclick={() => app.clearSuggestions()}>全部清除</button>
      </div>
    {/if}
    {#if app.editConfirm}
      <div class="sug-bar" id="edit-confirm">
        <span>改動講者會讓已完成的分析作廢，要繼續嗎？</span>
        <button class="btn small primary" type="button" id="edit-ok" onclick={() => app.confirmEdit()}>繼續</button>
        <button class="btn small ghost" type="button" id="edit-no" onclick={() => app.cancelEdit()}>取消</button>
      </div>
    {/if}
    <div class="split" class:no-video={!videoId}>
      {#if videoId}
        <div class="player" id="player-wrap">
          <Player bind:this={player} {videoId} {onTime} onReady={() => (hasPlayer = true)} onUnavailable={(why) => (unavailable = why)} />
        </div>
      {/if}
      <div class="transcript-col">
        <div class="toolbar">
          <p class="hint">點一句的文字標記從這一句開始是誰在說話；點時間可跳到影片該處；點每一段上方的標題可取消換人點。</p>
          {#if hasPlayer && !following}
            <button class="btn ghost small" id="follow" type="button" onclick={() => ((following = true), scrollNonce++)}>跟隨播放</button>
          {/if}
          {#if editable}
            <button class="btn ghost small" id="suggest" type="button" title="讀影片說明裡的時間表，建議每位候選人從哪一句開始" onclick={() => app.suggest()}>從影片說明產生建議</button>
            <button class="btn ghost small" id="rediscover" type="button" disabled={app.rediscovering} title="重新讀影片說明、重新找候選人並更新建議的換人點；你加的候選人和標的換人點都會保留（需要 OPENROUTER_API_KEY）" onclick={() => app.rediscover()}
              >重新找候選人</button
            >
          {/if}
          <span class="status" class:error={app.saveError} id="save-status" role="status">{app.saveStatus}</span>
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
      </div>
    </div>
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
