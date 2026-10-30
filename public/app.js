import { MOD, OTHER, SKIP, turns, buildSentences, hasSentencePunctuation, fmtTime, findCueIndex, applyCorrections, markTrimmed, speakersFromMarks, segmentsFromMarks, marksFromSpeakers, trimmedFlags, placeTurnPoint, removeTurnPoint, moveTurnPoint, turnPointRange } from './segment.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const PALETTE = ['#6b4fa3', '#b0476a', '#3d6e8f', '#8a6a2f', '#7d5a91', '#4f7f6a', '#9a5b3c', '#5a6c9e'];
const FN = ['acclaim', 'attack', 'defense', 'other'];
const FN_VAR = { acclaim: 'var(--acclaim)', attack: 'var(--attack)', defense: 'var(--defense)', other: 'var(--other)' };

const S = {
  config: null,
  runId: null, // 目前這筆分析在 data/<uuid>/ 的編號
  runs: [], // 伺服器上所有分析的摘要（分析紀錄清單）
  tab: 'src',
  pre: null, // 來源表單第一步的結果：{ url, rows: [{ name, number }], moderator }（還沒按「找候選人」是 null）
  candidates: [], // 由伺服器找出來：[{ id, number|null, name }]
  moderator: null,
  segments: [], // 由標記算出的段落：{ state, speaker, from, to, time, trimmed, reason, note }
  turnMarks: [], // 使用者標的換人點：[{ cue, speaker: 'mod'|'other'|'skip'|候選人 id, suggested? }]（不是 Jev 的標點 S.marks）
  warning: null, // 找候選人時的提醒（沒有金鑰、找不到人…）
  source: null,
  rawCues: [], // 載入時的原始字幕；cues 是套用人名校正後的版本
  cues: [],
  speakers: [],
  corrections: [],
  split: { state: 'idle', error: '' }, // idle | running | ok | error
  sentences: [],
  units: null, // 這份分析存的句子單位版本（還沒有分析是 null；1 = 標點／停頓／長度，2 = Jev 找句尾（舊分析），3 = 強標點）
  ends: null, // 版本 2 的每個 cue 的句尾機率
  marks: null, // 版本 2 的每個 cue 後面 Jev 預測的標點（只給畫面看）
  labels: new Map(),
  overrides: new Map(),
  links: new Map(),
  meta: null,
  stale: false,
  partial: false, // 這筆分析只有部分結果（取消、失敗或被中斷）
  analyzing: false, // 伺服器上這筆的分析正在跑
  activeCand: null,
  filter: { cand: 'all', fn: 'all', low: false },
};

/* ---------- 共用 ---------- */

// 候選人的號次可能沒有（影片說明沒寫）：徽章改用發言順序，標籤只有名字
function cands() {
  return S.candidates.map((c, i) => {
    const name = String(c.name || '').trim();
    const num = c.number ?? null;
    return {
      id: c.id,
      number: num,
      name,
      label: num ? `${num}號${name ? ` ${name}` : ''}` : name || `候選人${i + 1}`,
      short: String(num ?? i + 1),
      color: PALETTE[i % PALETTE.length],
    };
  });
}
function who(id) {
  if (id === MOD) return { id: MOD, label: '主持人', short: '主持', color: 'var(--other)', mod: true };
  if (id === 'other') return { id, label: '其他', short: '其他', color: 'var(--other)', mod: true };
  if (id === 'trimmed') return { id, label: '略過內容', short: '略', color: 'var(--other)', mod: true };
  const c = cands().find((x) => x.id === id);
  return c || { id, label: '未知', short: '?', color: 'var(--other)', mod: true };
}
function badge(id, withName = true) {
  const w = who(id);
  return `<span class="who"><span class="badge${w.mod ? ' mod' : ''}" style="--c:${w.color}">${esc(w.short)}</span>${
    withName && !w.mod ? esc(w.name || w.label) : withName ? '主持人' : ''
  }</span>`;
}
async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `伺服器回傳 ${r.status}`);
  return j;
}

/* ---------- 分析紀錄（data/<uuid>/） ---------- */

const STAGE_LABEL = { transcript: '抓字幕', speakers: '講者', analysis: '分類' };
const STATE_LABEL = { pending: '待處理', running: '進行中', done: '完成', failed: '失敗' };
const KIND_LABEL = { youtube: 'YouTube', paste: '貼上的逐字稿', sample: '範例資料' };
const STAGES = ['transcript', 'speakers', 'analysis'];

async function loadRuns() {
  try {
    S.runs = (await api('GET', '/api/runs')).runs;
  } catch {}
  renderRuns();
}
// 目前這筆的某一步剛剛開始／失敗：先在畫面上反映（之後 loadRuns 會用伺服器上的為準）
function localStage(stage, status, error) {
  const r = S.runs.find((x) => x.id === S.runId);
  if (r?.stages) r.stages[stage] = { ...r.stages[stage], status, error: status === 'failed' ? error : undefined };
  renderRuns();
}
const chip = (stage, st = { status: 'pending' }) =>
  `<span class="rs ${st.status}" title="${esc(`${STAGE_LABEL[stage]}：${STATE_LABEL[st.status]}${st.error ? `（${st.error}）` : ''}`)}"><i></i>${STAGE_LABEL[stage]}</span>`;

function renderRuns() {
  const el = $('#runs');
  if (!S.runs.length) el.innerHTML = '<p class="hint">還沒有分析紀錄。</p>';
  else
    el.innerHTML = S.runs
      .map((r) => {
        if (r.unreadable) return `<div class="run-row unreadable" title="${esc(r.error || '')}"><span class="run-title">讀不了的紀錄 ${esc(r.id.slice(0, 8))}</span><span></span><span></span></div>`;
        const title = r.source?.title || r.source?.url || KIND_LABEL[r.source?.kind] || '分析';
        const when = new Date(r.createdAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        return `<button type="button" class="run-row${r.id === S.runId ? ' current' : ''}" data-run="${r.id}" title="${esc(`${KIND_LABEL[r.source?.kind] || ''} ${r.id}`)}">
          <span class="run-title">${esc(title)}${r.candidates?.length ? `<span class="hint">　${esc(r.candidates.join('、'))}</span>` : ''}</span>
          <span class="run-time">${esc(when)}</span>
          <span class="run-chips">${STAGES.map((s) => chip(s, r.stages?.[s])).join('')}</span></button>`;
      })
      .join('');
  renderRunBar();
}

// 目前這筆還沒做完的下一步：失敗或沒做的步驟可以從那一步繼續（前面做完的不會重做）
const nextStage = (r) => STAGES.find((s) => r?.stages?.[s]?.status !== 'done');
function renderRunBar() {
  const bar = $('#run-bar');
  const r = S.runs.find((x) => x.id === S.runId);
  const stage = nextStage(r);
  if (!r || !stage) {
    bar.hidden = true;
    return;
  }
  const st = r.stages[stage];
  bar.hidden = false;
  if (st.status === 'running') {
    const pr = st.progress;
    bar.innerHTML = `<span>目前這筆：${STAGE_LABEL[stage]}進行中…${stage === 'analysis' && pr?.total ? `（${pr.done} / ${pr.total}）` : ''}</span>${
      stage === 'analysis' ? '<button class="btn small ghost" id="cancel-analysis" type="button">取消分析</button>' : ''
    }`;
    return;
  }
  if (stage === 'analysis' && st.status === 'failed' && S.partial && S.labels.size) {
    bar.innerHTML = `<span>目前這筆：分類中斷，已分析 ${S.labels.size} / ${analysisExpected()} 句（<span class="err">${esc(st.error || '')}</span>）</span>
      <button class="btn primary small" id="continue-analysis" type="button">接續分析</button>
      <button class="btn small ghost" id="restart-analysis" type="button">從第 1 批重跑</button>`;
    return;
  }
  const canResume = !(stage === 'transcript' && r.source.kind !== 'youtube');
  bar.innerHTML = `<span>目前這筆：下一步是「${STAGE_LABEL[stage]}」${st.status === 'failed' ? `（失敗：<span class="err">${esc(st.error || '')}</span>）` : '（還沒做）'}</span>${
    canResume ? `<button class="btn primary small" id="resume" type="button">從這一步繼續</button>` : ''
  }`;
}
$('#runs-refresh').addEventListener('click', loadRuns);
$('#runs').addEventListener('click', (e) => {
  const row = e.target.closest('[data-run]');
  if (row) openRun(row.dataset.run).catch((err) => ($('#load-status').textContent = `打不開這筆：${err.message}`));
});
$('#run-bar').addEventListener('click', (e) => {
  if (e.target.closest('#cancel-analysis')) return cancelAnalysisRun();
  if (e.target.closest('#continue-analysis')) return startAnalysis('continue');
  if (e.target.closest('#restart-analysis')) return startAnalysis('restart');
  if (!e.target.closest('#resume')) return;
  const r = S.runs.find((x) => x.id === S.runId);
  const stage = nextStage(r);
  if (stage === 'transcript') {
    $('[data-tab="src"]').click();
    $('#yt-url').value = r.source.url || `https://www.youtube.com/watch?v=${r.source.videoId}`;
    S.resumeRunId = S.runId; // 網址、對照逐字稿、候選人都用紀錄裡存的
    $('#load').click();
  } else if (stage === 'speakers') runSplit();
  else if (stage === 'analysis') $('#analyze').click();
});

// 分析本身由伺服器跑並存檔；網頁只會存「手動改的類別」，不會寫標記結果
function saveAnalysis() {
  if (!S.runId || !S.labels.size) return;
  api('PUT', `/api/runs/${S.runId}/overrides`, { overrides: [...S.overrides.entries()] }).catch(() => {});
}
let saveTimer = null;
const saveAnalysisSoon = () => (clearTimeout(saveTimer), (saveTimer = setTimeout(saveAnalysis, 500)));

// 讀 NDJSON 串流：progress 事件更新狀態，result 回傳資料，error 丟錯
async function postStream(url, body, onProgress, signal) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' }, body: JSON.stringify(body), signal });
  if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error || `伺服器回傳 ${r.status}`);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  let result;
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    const lines = buf.split('\n');
    buf = done ? '' : lines.pop();
    for (const line of lines.filter(Boolean)) {
      const ev = JSON.parse(line);
      if (ev.type === 'progress') onProgress(ev);
      else if (ev.type === 'result') result = ev.data;
      else if (ev.type === 'error') throw new Error(ev.error);
    }
    if (done) break;
  }
  if (!result) throw new Error('伺服器沒有回傳結果');
  return result;
}

const mb = (n) => `${(n / 1048576).toFixed(0)} MB`;
const pct = (p) => (p.total ? `${Math.round((p.done / p.total) * 100)}%` : '');
function progressText(p) {
  if (p.stage === 'ytdlp') return `第一次使用，正在下載音訊工具（${mb(p.done)}）`;
  if (p.stage === 'audio') return `下載影片音檔中 ${pct(p)}${p.total ? `（${mb(p.done)}/${mb(p.total)}）` : ''}`;
  if (p.stage === 'chunks') return `語音轉文字中 ${p.done} / ${p.total} 段，長影片需要幾分鐘，請保持此頁開啟`;
  if (p.stage === 'align') return '對齊對照逐字稿和影片的語音中…';
  return '處理中…';
}

const L = (kind, key) => S.config?.labels?.[kind]?.[key] ?? key;
const eff = (id) => S.overrides.get(id) ?? S.labels.get(id)?.function;

/* ---------- 步驟 1：來源 ---------- */

const LOAD_LABEL = { src: '開始轉錄', sample: '載入範例' };
// 「影片網址」分頁要先找候選人、確認過才出現「開始轉錄」；範例資料一直有「載入範例」
const syncLoadButton = () => ($('#load').hidden = S.tab === 'src' && !S.pre);
document.querySelectorAll('.tab').forEach((t) =>
  t.addEventListener('click', () => {
    S.tab = t.dataset.tab;
    document.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.dataset.panel !== S.tab));
    $('#load').textContent = LOAD_LABEL[S.tab];
    syncLoadButton();
    $('#load-status').textContent = '';
  })
);

// ---- 確認候選人（還沒轉錄，不建立紀錄）----
const preRowHtml = (r, i) =>
  `<div class="pre-row" data-i="${i}"><input class="pre-name" type="text" maxlength="40" placeholder="姓名" aria-label="姓名" value="${esc(r.name)}" autocomplete="off"><input class="pre-num" type="number" min="1" max="99" placeholder="號次" aria-label="號次" value="${esc(r.number ?? '')}"><button class="btn small ghost" type="button" data-del="${i}">刪除</button></div>`;
function renderPre() {
  $('#pre-rows').innerHTML = (S.pre?.rows ?? []).map(preRowHtml).join('');
  $('#pre-moderator').value = S.pre?.moderator ?? '';
  $('#pre-cands').hidden = !S.pre;
  syncLoadButton();
}
// 把畫面上輸入框的內容讀回來（名字去空白、空的丟掉、號次沒填就是 null）
function readPre() {
  const rows = [...document.querySelectorAll('#pre-rows .pre-row')].map((el) => ({ name: $('.pre-name', el).value.trim(), number: $('.pre-num', el).value }));
  return {
    rows,
    candidates: rows.filter((r) => r.name).map((r) => ({ name: r.name, number: r.number === '' ? null : Number(r.number) })),
    moderator: $('#pre-moderator').value.trim(),
  };
}
$('#pre-rows').addEventListener('click', (e) => {
  const b = e.target.closest('[data-del]');
  if (!b) return;
  const { rows, moderator } = readPre();
  rows.splice(Number(b.dataset.del), 1);
  S.pre = { ...S.pre, rows, moderator };
  renderPre();
});
$('#pre-add').addEventListener('click', () => {
  const { rows, moderator } = readPre();
  S.pre = { ...S.pre, rows: [...rows, { name: '', number: '' }], moderator };
  renderPre();
  [...document.querySelectorAll('#pre-rows .pre-name')].at(-1)?.focus();
});
// 換了網址：之前找到的候選人不算數，要重新找
$('#yt-url').addEventListener('input', () => {
  if (S.pre && S.pre.url !== $('#yt-url').value.trim()) {
    S.pre = null;
    renderPre();
    $('#load-status').textContent = '';
  }
});
$('#find-cands').addEventListener('click', async () => {
  const btn = $('#find-cands');
  const status = $('#load-status');
  status.classList.remove('error');
  const url = $('#yt-url').value.trim();
  if (!url) {
    status.textContent = '請先貼上 YouTube 影片網址';
    status.classList.add('error');
    return;
  }
  btn.disabled = true;
  status.textContent = '正在讀影片的標題和說明，找出候選人…';
  try {
    const r = await api('POST', '/api/candidates', { url });
    S.pre = { url, rows: r.candidates.map((c) => ({ name: c.name, number: c.number ?? '' })), moderator: r.moderator ?? '' };
    renderPre();
    status.textContent = r.warning || `找到 ${r.candidates.length} 位候選人${r.moderator ? '和主持人' : ''}，請確認後按「開始轉錄」。`;
  } catch (e) {
    status.textContent = e.message;
    status.classList.add('error');
  } finally {
    btn.disabled = false;
  }
});

$('#load').addEventListener('click', async () => {
  const btn = $('#load');
  const status = $('#load-status');
  status.classList.remove('error');
  try {
    btn.disabled = true;
    if (S.tab === 'src') {
      const url = $('#yt-url').value.trim();
      if (!url && !S.resumeRunId) throw new Error('請先貼上 YouTube 影片網址');
      if (!S.pre && !S.resumeRunId) throw new Error('請先按「找候選人」，確認候選人之後再開始轉錄');
      status.textContent = '準備中…';
      const body = S.resumeRunId ? { runId: S.resumeRunId } : { url, reference: $('#reference').value, candidates: readPre().candidates, moderator: readPre().moderator };
      S.resumeRunId = null;
      const r = await postStream('/api/transcript', body, (p) => {
        if (p.stage === 'run') {
          S.runId = p.runId; // 伺服器一開始就給編號：就算後面失敗，這筆也已經記下來了
          loadRuns();
        }
        status.textContent = progressText(p);
      });
      S.runId = r.runId;
      S.source = { videoId: r.videoId, title: r.title, lang: r.lang, auto: r.auto, via: r.via };
      S.cues = r.cues;
      S.pre = null;
      renderPre();
    } else {
      const r = await (await fetch('sample.json')).json();
      // 範例資料自帶候選人和講者（c1、c2… 對應候選人清單的第 1、2… 位），不需要金鑰
      S.candidates = r.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
      S.source = { title: r.title };
      S.cues = r.cues;
      S.fixedSpeakers = r.speakers ?? null;
      S.runId = (await api('POST', '/api/runs', { source: { kind: 'sample', title: r.title } })).run.id;
      await api('PUT', `/api/runs/${S.runId}/transcript`, { title: r.title, cues: r.cues });
      if (S.fixedSpeakers) await api('PUT', `/api/runs/${S.runId}/speakers`, { candidates: S.candidates, speakers: S.fixedSpeakers });
    }
    if (S.tab !== 'sample') S.fixedSpeakers = null;
    status.textContent = `讀到 ${S.cues.length} 段字幕`;
    afterLoad();
  } catch (e) {
    status.textContent = e.message;
    status.classList.add('error');
  } finally {
    btn.disabled = false;
  }
});

function afterLoad() {
  S.rawCues = S.cues;
  S.speakers = S.fixedSpeakers || new Array(S.cues.length).fill(MOD);
  S.corrections = [];
  S.segments = [];
  S.turnMarks = [];
  S.warning = null;
  S.moderator = null;
  if (!S.fixedSpeakers) S.candidates = [];
  S.split = S.fixedSpeakers ? { state: 'ok', error: '' } : { state: 'idle', error: '' };
  resetAnalysis();
  renderPlayer();
  renderSpeakers();
  $('#step-speakers').hidden = false;
  $('#step-analyze').hidden = false;
  $('#step-results').hidden = true;
  $('#step-speakers').scrollIntoView({ behavior: 'smooth', block: 'start' });
  renderSplitUi();
  loadRuns();
  if (!S.fixedSpeakers) runSplit();
}

/* ---------- 步驟 2：講者 ---------- */

// ---- 影片與逐字稿同步（YouTube IFrame Player API） ----

const P = { player: null, timer: null, cur: -1, following: true, autoScrollAt: 0, token: 0 };
let ytApi;
function loadYtApi() {
  ytApi ||= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => reject(new Error('載入失敗'));
    document.head.append(s);
    setTimeout(() => reject(new Error('逾時')), 8000);
  }).catch((e) => {
    ytApi = null;
    throw e;
  });
  return ytApi;
}

function destroyPlayer() {
  clearInterval(P.timer);
  P.timer = null;
  try {
    P.player?.destroy();
  } catch {}
  P.player = null;
  P.cur = -1;
  P.following = true;
  updateFollowUi();
}

function updateFollowUi() {
  $('#follow').hidden = !(P.player && !P.following);
}

function setCurrent(i) {
  if (P.cur >= 0) $(`#transcript .line[data-i="${P.cur}"]`)?.classList.remove('current');
  P.cur = i;
  const el = i >= 0 ? $(`#transcript .line[data-i="${i}"]`) : null;
  if (!el) return;
  el.classList.add('current');
  if (!P.following) return;
  const box = $('#transcript');
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const headroom = 48; // 講者標題列 sticky，會蓋住頂端
  if (r.top < b.top + headroom || r.bottom > b.bottom) {
    P.autoScrollAt = Date.now();
    box.scrollTo({ top: box.scrollTop + (r.top - b.top) - box.clientHeight / 2, behavior: 'smooth' });
  }
}

function tick() {
  if (typeof P.player?.getCurrentTime !== 'function') return;
  const i = findCueIndex(S.cues, P.player.getCurrentTime());
  if (i !== P.cur) setCurrent(i);
}

// 逐字稿的來源（舊的紀錄是字幕或本機語音轉文字）
const VIA_LABEL = { cloud: '雲端語音辨識（機器辨識，可能有錯字）', 'cloud+reference': '對照逐字稿，時間或標點用影片的語音補', reference: '對照逐字稿', whisper: '語音轉文字（機器辨識，可能有錯字）' };
function renderPlayer() {
  const wrap = $('#player-wrap');
  const id = S.source?.videoId;
  const token = ++P.token;
  destroyPlayer();
  wrap.hidden = !id;
  wrap.parentElement.classList.toggle('no-video', !id);
  $('#player').innerHTML = id ? '<div id="yt"></div>' : '';
  const m = S.source || {};
  const meta = [
    m.title,
    VIA_LABEL[m.via] ?? (m.lang && `字幕語言 ${m.lang}${m.auto ? '（自動字幕）' : m.auto === false ? '（上傳字幕）' : ''}`),
    `${S.cues.length} 段`,
  ]
    .filter(Boolean)
    .join('，');
  $('#source-meta').textContent = meta;
  if (!id) return;
  loadYtApi()
    .then((YT) => {
      if (token !== P.token) return;
      P.player = new YT.Player('yt', {
        videoId: id,
        playerVars: { rel: 0 },
        events: { onReady: () => token === P.token && (P.timer = setInterval(tick, 250)) },
      });
      updateFollowUi();
    })
    .catch((e) => {
      if (token !== P.token) return;
      // 播放器 API 載入失敗：退回一般嵌入，影片還能看，但不同步
      $('#player').innerHTML = `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0" title="影片" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
      $('#source-meta').textContent = `${meta}（影片同步無法使用：${e.message}）`;
    });
}
function seek(t) {
  if (typeof P.player?.seekTo !== 'function') return;
  P.player.seekTo(t, true);
  P.player.playVideo();
}
function seekToCue(i) {
  if (typeof P.player?.seekTo !== 'function') return;
  P.following = true;
  updateFollowUi();
  seek(S.cues[i].start);
  setCurrent(i);
}

// 使用者自己捲動逐字稿時，暫停自動跟隨
const stopFollowing = () => {
  if (!P.player || Date.now() - P.autoScrollAt < 800) return;
  P.following = false;
  updateFollowUi();
};
$('#transcript').addEventListener('wheel', stopFollowing, { passive: true });
$('#transcript').addEventListener('touchmove', stopFollowing, { passive: true });
$('#transcript').addEventListener('pointerdown', (e) => e.target === e.currentTarget && stopFollowing()); // 拖捲軸
$('#follow').addEventListener('click', () => {
  P.following = true;
  updateFollowUi();
  setCurrent(-1); // 強制重新捲到目前這句
  tick();
});

const skipWhy = (cue) => (cue?.trimReason && cue.trimReason !== '使用者標記略過' ? `：${cue.trimReason}` : '');
function renderSpeakers() {
  const ts = turns(S.cues, S.speakers, S.cues.map((c) => c.trimmed));
  const suggestedAt = new Set(S.turnMarks.filter((m) => m.suggested).map((m) => m.cue));
  const pointAt = new Set(S.turnMarks.map((m) => m.cue));
  const editable = canEditSpeakers();
  const total = S.cues.at(-1)?.end || 1;
  $('#timeline').innerHTML = ts
    .map((t) => {
      const w = who(t.speaker);
      const dur = Math.max(0.5, S.cues[t.to].end - S.cues[t.from].start);
      const why = t.trimmed ? `（略過${esc(skipWhy(S.cues[t.from]))}）` : '';
      return `<button type="button" class="${[w.mod ? 'mod' : '', t.trimmed ? 'trim' : '', suggestedAt.has(t.from) ? 'suggested' : ''].join(' ').trim()}" style="--c:${w.color};flex:${(dur / total) * 1000}"
        data-from="${t.from}" title="${esc(w.label)} ${fmtTime(S.cues[t.from].start)}–${fmtTime(S.cues[t.to].end)}${why}"></button>`;
    })
    .join('');

  const time = {};
  for (const t of ts) time[t.speaker] = (time[t.speaker] || 0) + S.cues[t.to].end - S.cues[t.from].start;
  $('#speaker-legend').innerHTML = [MOD, ...cands().map((c) => c.id), ...(time.other ? ['other'] : [])]
    .map((id) => `<span>${badge(id)} ${fmtTime(time[id] || 0)}</span>`)
    .join('');

  $('#transcript').innerHTML = ts
    .map((t) => {
      const w = who(t.speaker);
      let lines = '';
      for (let i = t.from; i <= t.to; i++) {
        lines += `<p class="line" data-i="${i}"><button class="ts" type="button" data-seek="${S.cues[i].start}">${fmtTime(
          S.cues[i].start
        )}</button><span class="txt"${editable ? ' title="點一下：從這一句開始換人"' : ''}>${esc(S.cues[i].text)}${esc(S.marks?.[i] || '')}</span></p>`;
      }
      const sug = suggestedAt.has(t.from);
      const first = editable && t.from === 0; // 第一段：點標題選一開始是誰在說話
      const removable = editable && t.from > 0 && pointAt.has(t.from);
      const tag = (t.trimmed ? `<span class="trim-tag">略過${esc(skipWhy(S.cues[t.from]))}</span>` : '') + (sug ? '<span class="sug-tag">建議</span>' : '');
      return `<section class="turn${w.mod ? ' mod' : ''}${t.trimmed ? ' trimmed' : ''}${sug ? ' suggested' : ''}" style="--c:${w.color}" id="turn-${t.from}">
        <div class="turn-head${removable || first ? ' removable' : ''}"${removable ? ` data-point="${t.from}" draggable="true" role="button" tabindex="0" title="點一下取消這個換人點（這一段併入前一段）；拖到另一句可以移動換人點"` : ''}${first ? ' data-first="1" role="button" tabindex="0" title="點一下選擇一開始是誰在說話"' : ''}>${badge(t.speaker)}${tag}${removable ? '<span class="tp-x">✕ 取消換人點</span>' : ''}${first ? '<span class="tp-x">✎ 選擇一開始是誰在說話</span>' : ''}<span class="span">${fmtTime(S.cues[t.from].start)}–${fmtTime(S.cues[t.to].end)}</span></div>${lines}</section>`;
    })
    .join('');
  renderAnalyzeInfo();
  const cur = P.cur;
  P.cur = -1;
  if (cur >= 0) {
    const following = P.following;
    P.following = false; // 重畫後只還原標示，不要把捲動位置搶走
    setCurrent(cur);
    P.following = following;
  }
}
$('#timeline').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const from = Number(b.dataset.from);
  seek(S.cues[from].start);
  const el = $(`#turn-${from}`);
  if (el) $('#transcript').scrollTo({ top: el.offsetTop - $('#transcript').offsetTop, behavior: 'smooth' });
});
// 點一句的文字：可以改講者時，開啟講者清單（放換人點）；不能改（範例資料、講者還沒好）時跳到影片該處。時間按鈕一律是跳到影片該處
$('#transcript').addEventListener('click', (e) => {
  const first = e.target.closest('.turn-head[data-first]');
  if (first) return openMenu(0, first);
  const head = e.target.closest('.turn-head[data-point]');
  if (head) return removeMark(Number(head.dataset.point));
  const line = e.target.closest('.line');
  if (!line) return;
  if (e.target.closest('.txt') && canEditSpeakers()) return openMenu(Number(line.dataset.i), line);
  if (e.target.closest('.txt, [data-seek]')) seekToCue(Number(line.dataset.i));
});
// 拖曳標題移動換人點：丟在哪一句，換人點就移到那一句（只能在前後兩個換人點之間）
let drag = null;
const clearDrop = () => $('#transcript .line.drop-target')?.classList.remove('drop-target');
const dropLine = (e) => {
  if (!drag) return null;
  const line = e.target.closest?.('.line');
  const i = line ? Number(line.dataset.i) : -1;
  return line && i > drag.lo && i < drag.hi && i !== drag.from ? line : null;
};
$('#transcript').addEventListener('dragstart', (e) => {
  const h = e.target.closest?.('.turn-head[data-point]');
  if (!h || !canEditSpeakers()) return e.preventDefault();
  const from = Number(h.dataset.point);
  drag = { from, ...turnPointRange(S.turnMarks, S.rawCues.length, from) };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', String(from));
  h.classList.add('dragging');
});
$('#transcript').addEventListener('dragover', (e) => {
  clearDrop();
  const line = dropLine(e);
  if (!line) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  line.classList.add('drop-target');
});
$('#transcript').addEventListener('drop', (e) => {
  const line = dropLine(e);
  clearDrop();
  if (!line) return;
  e.preventDefault();
  const { from } = drag;
  const to = Number(line.dataset.i);
  editAssignment(() => (S.turnMarks = moveTurnPoint(S.turnMarks, S.rawCues.length, from, to)));
});
$('#transcript').addEventListener('dragend', () => {
  drag = null;
  clearDrop();
  $('#transcript .turn-head.dragging')?.classList.remove('dragging');
});
$('#transcript').addEventListener('keydown', (e) => {
  const head = e.target.closest?.('.turn-head[data-point], .turn-head[data-first]');
  if (!head || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  if (head.dataset.first) openMenu(0, head);
  else removeMark(Number(head.dataset.point));
});

// ---- 講者：用模型找候選人，換人點由使用者標記 ----

let splitAbort = null;
let splitTimer = null;
let assignTimer = null;
let saveSeq = 0;

// 目前的標記換算成每個 cue 的講者、段落與略過（資料來源永遠是 S.turnMarks）
function applyTurnMarks() {
  S.speakers = speakersFromMarks(S.turnMarks, S.rawCues.length);
  S.segments = segmentsFromMarks(S.turnMarks, S.candidates, S.rawCues);
  S.cues = markTrimmed(applyCorrections(S.rawCues, S.corrections), S.segments);
}
const labelAt = (i) => {
  let sp = MOD;
  for (const m of S.turnMarks) {
    if (m.cue > i) break;
    sp = m.speaker;
  }
  return sp;
};
const canEditSpeakers = () => S.split.state === 'ok' && !S.fixedSpeakers && Boolean(S.runId);
const setSaveStatus = (text, error = false) => {
  const el = $('#save-status');
  el.textContent = text;
  el.classList.toggle('error', error);
};
const analysisStatus = () => S.runs.find((x) => x.id === S.runId)?.stages?.analysis?.status;

function renderSplitUi() {
  const st = $('#split-status');
  const sp = S.split;
  st.classList.toggle('error', sp.state === 'error');
  if (sp.state === 'error') st.textContent = sp.error;
  else if (sp.state === 'ok')
    st.textContent = S.fixedSpeakers
      ? '範例資料自帶候選人和講者標記。'
      : S.warning || (S.candidates.length ? `找到 ${S.candidates.length} 位候選人。` : '沒有找到候選人，請自己加入。');
  else if (sp.state === 'idle') st.textContent = '';
  // running 時由計時器更新文字
  const editable = canEditSpeakers();
  $('#suggest').hidden = !editable;
  $('#rediscover').hidden = !editable;
  $('#assign-hint').textContent = !editable
    ? ''
    : !S.candidates.length
      ? '先按下面的「＋ 加入候選人」，再標記每個人從哪一句開始說話。'
      : S.turnMarks.some((m) => m.speaker !== MOD && m.speaker !== OTHER && m.speaker !== SKIP)
        ? '點一句的文字，選這一句開始是誰在說話（放一個換人點）：前面的句子不變，那個人說到下一個換人點。點每一段上方的標題可以取消那個換人點，把標題拖到另一句可以移動換人點；點時間可以跳到影片該處。虛線的是影片說明建議的。'
        : '點一句的文字，選這一句開始是誰在說話（放一個換人點），一直到下一個換人點；點每一段上方的標題可以取消換人點。';
  $('#split-note').textContent = S.fixedSpeakers
    ? ''
    : '找候選人時，影片標題、說明和逐字稿開頭會送到 OpenRouter 及其模型供應商（免費模型的供應商可能保留這些文字）；講者標記只在這台電腦上處理，不會送出。';
  // 候選人（可以改名、改號次、刪除、新增）；沒有任何發言的標示出來
  const spoke = new Set(S.speakers);
  $('#cand-chips').innerHTML =
    cands()
      .map((c) =>
        editable
          ? `<button type="button" class="chip${spoke.has(c.id) ? '' : ' silent'}" data-cand="${esc(c.id)}" title="改名、號次或刪除">${badge(c.id)}${spoke.has(c.id) ? '' : '（還沒標記發言）'} ✎</button>`
          : `<span class="chip${spoke.has(c.id) ? '' : ' silent'}">${badge(c.id)}${spoke.has(c.id) ? '' : '（沒找到發言）'}</span>`
      )
      .join('') + (editable && S.candidates.length < 12 ? '<button type="button" class="chip add" data-cand="new">＋ 加入候選人</button>' : '');
  if (!editable) $('#cand-form').hidden = true;
  // 略過的部分：不刪除，只標示出來
  const tn = $('#trim-note');
  const trimmed = (S.segments || []).filter((g) => g.trimmed);
  tn.hidden = !trimmed.length;
  const secs = trimmed.reduce((n, g) => n + Math.max(0, g.time.end - g.time.start), 0);
  tn.textContent = trimmed.length
    ? `略過 ${trimmed.length} 段，共 ${fmtTime(secs)}（${[...new Set(trimmed.map((g) => g.reason))].filter(Boolean).join('、')}）。內容仍保留並以灰底標示，分析時會跳過。`
    : '';
  const list = $('#corrections');
  list.hidden = !S.corrections.length;
  list.innerHTML = S.corrections.length
    ? `<li>已校正候選人姓名（舊的紀錄）：</li>${S.corrections.map((c) => `<li><b>${esc(c.from)}</b> → <b>${esc(c.to)}</b>（${c.count} 處）</li>`).join('')}`
    : '';
  // 影片說明建議的標記
  const nSug = S.turnMarks.filter((m) => m.suggested).length;
  $('#sug-bar').hidden = !(editable && nSug);
  $('#sug-text').textContent = `${nSug} 個換人點來自影片說明（虛線標示），還沒確認。`;
  renderAnalyzeInfo();
}

async function runSplit() {
  splitAbort?.abort();
  clearInterval(splitTimer);
  clearTimeout(assignTimer);
  // 沒有金鑰也照常呼叫：伺服器會完成這一步，只是候選人是空的，使用者自己加
  const ac = (splitAbort = new AbortController());
  S.split = { state: 'running', error: '' };
  localStage('speakers', 'running');
  S.turnMarks = [];
  S.corrections = [];
  S.candidates = [];
  S.warning = null;
  applyTurnMarks();
  markStale();
  renderSpeakers();
  renderSplitUi();
  const t0 = Date.now();
  let seenProgress = false;
  const tickText = () => {
    const s = Math.round((Date.now() - t0) / 1000);
    $('#split-status').textContent = `正在從影片資訊找出候選人（已等待 ${s} 秒）`;
  };
  tickText();
  splitTimer = setInterval(tickText, 1000);
  try {
    const r = await postStream(
      '/api/speakers',
      { runId: S.runId, videoId: S.source?.videoId, cues: S.rawCues.map(({ text, start }) => ({ text, start })) },
      () => {
        if (!seenProgress) (seenProgress = true), loadRuns(); // 伺服器已經標成進行中了，重抓一次清單
        tickText();
      },
      ac.signal
    );
    if (ac.signal.aborted) return;
    S.candidates = r.candidates.map((c) => ({ id: c.id, number: c.number ?? null, name: c.name }));
    S.moderator = r.moderator ?? null;
    S.corrections = r.corrections || [];
    S.turnMarks = r.marks || [];
    S.warning = r.warning || null;
    applyTurnMarks();
    S.split = { state: 'ok', error: '' };
  } catch (e) {
    if (ac.signal.aborted) return;
    S.split = { state: 'error', error: `找候選人失敗：${e.message}` };
    localStage('speakers', 'failed', e.message);
  } finally {
    if (splitAbort === ac) clearInterval(splitTimer);
  }
  loadRuns();
  resetAnalysis();
  renderSpeakers();
  renderSplitUi();
  $('#step-results').hidden = true;
}

// ---- 使用者改標記 / 候選人：先在畫面上套用，稍後存到伺服器（存了就會讓這筆已完成的分析作廢）----

let pendingEdit = null;
// change() 修改 S.turnMarks / S.candidates；flagsOnly：只是確認或清除建議的標記，不改變任何人的發言
function editAssignment(change, { flagsOnly = false } = {}) {
  if (!canEditSpeakers()) return;
  if (S.analyzing) return setSaveStatus('分析進行中，請先取消分析再改講者', true);
  const hasAnalysis = S.labels.size > 0 || S.partial || analysisStatus() === 'done';
  const go = () => {
    change();
    applyTurnMarks();
    if (hasAnalysis && !flagsOnly) {
      resetAnalysis();
      $('#step-results').hidden = true;
    }
    renderSpeakers();
    renderSplitUi();
    scheduleSave();
  };
  if (hasAnalysis && !flagsOnly) {
    pendingEdit = go;
    $('#edit-confirm').hidden = false;
  } else go();
}
$('#edit-ok').addEventListener('click', () => {
  $('#edit-confirm').hidden = true;
  const go = pendingEdit;
  pendingEdit = null;
  go?.();
});
$('#edit-no').addEventListener('click', () => {
  $('#edit-confirm').hidden = true;
  pendingEdit = null;
});

let pendingSave = null; // 已排程、還沒送出的存檔（600 ms 內的改動）；flushSave 可以提前送出
function scheduleSave() {
  clearTimeout(assignTimer);
  const runId = S.runId;
  const body = { candidates: S.candidates.map(({ id, number, name }) => ({ id, number, name })), marks: S.turnMarks };
  setSaveStatus('儲存中…');
  const seq = ++saveSeq;
  pendingSave = { runId, body };
  assignTimer = setTimeout(async () => {
    pendingSave = null;
    try {
      await api('PUT', `/api/runs/${runId}/speakers`, body);
      if (seq === saveSeq) setSaveStatus('已儲存');
      loadRuns();
    } catch (e) {
      setSaveStatus(`儲存失敗：${e.message}`, true);
    }
  }, 600);
}

// 還有排隊中的存檔就先送出去（伺服器要用最新存的結果做事）
async function flushSave() {
  if (!pendingSave) return;
  clearTimeout(assignTimer);
  const { runId, body } = pendingSave;
  pendingSave = null;
  await api('PUT', `/api/runs/${runId}/speakers`, body);
}

// 換人點：第 i 句開始是 speaker，前面的句子不變，到下一個換人點為止都是 speaker；已經是換人點就改那個點的講者（規則在 placeTurnPoint）
function setMark(i, speaker) {
  if (placeTurnPoint(S.turnMarks, S.rawCues.length, i, speaker) === S.turnMarks) return;
  editAssignment(() => (S.turnMarks = placeTurnPoint(S.turnMarks, S.rawCues.length, i, speaker)));
}
const removeMark = (i) => editAssignment(() => (S.turnMarks = removeTurnPoint(S.turnMarks, i)));

// 「換人」選單
const menu = $('#turn-menu');
const closeMenu = () => (menu.hidden = true);
function openMenu(i, anchor) {
  const cur = labelAt(i);
  const item = (id, label, color) =>
    `<button type="button" role="menuitem" data-speaker="${esc(id)}" class="${cur === id ? 'on' : ''}">${color ? `<span class="badge" style="--c:${color}">&nbsp;</span>` : ''}${esc(label)}${cur === id ? '（目前）' : ''}</button>`;
  menu.innerHTML =
    `<div class="hint" style="margin:4px 8px">${i === 0 ? '一開始是誰在說話：' : `${fmtTime(S.cues[i].start)} 這一句開始是：`}</div>` +
    item(MOD, '主持人') +
    cands().map((c) => item(c.id, c.label, c.color)).join('') +
    item(OTHER, '其他') +
    item(SKIP, '略過（不分析）');
  menu.dataset.cue = i;
  menu.hidden = false;
  const r = anchor.getBoundingClientRect();
  menu.style.top = `${window.scrollY + r.bottom + 4}px`;
  menu.style.left = `${Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - menu.offsetWidth - 8))}px`;
  menu.querySelector('button')?.focus();
}
menu.addEventListener('click', (e) => {
  const i = Number(menu.dataset.cue);
  const b = e.target.closest('button');
  if (!b) return;
  closeMenu();
  setMark(i, b.dataset.speaker);
});
document.addEventListener('click', (e) => {
  if (!menu.hidden && !e.target.closest('#turn-menu') && !e.target.closest('#transcript .txt, #transcript .turn-head[data-first]')) closeMenu();
});
document.addEventListener('keydown', (e) => e.key === 'Escape' && closeMenu());

// 建議的標記：全部確認／全部清除；也可以隨時重新產生
$('#sug-bar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sug]');
  if (!b) return;
  if (b.dataset.sug === 'confirm') editAssignment(() => (S.turnMarks = S.turnMarks.map(({ cue, speaker }) => ({ cue, speaker }))), { flagsOnly: true });
  else editAssignment(() => (S.turnMarks = S.turnMarks.filter((m) => !m.suggested)));
});
$('#suggest').addEventListener('click', () => {
  if (!canEditSpeakers()) return;
  if (S.analyzing) return setSaveStatus('分析進行中，請先取消分析再改講者', true);
  const hasAnalysis = S.labels.size > 0 || S.partial || analysisStatus() === 'done';
  const go = async () => {
    clearTimeout(assignTimer);
    setSaveStatus('讀取影片說明…');
    try {
      const r = await api('POST', `/api/runs/${S.runId}/speakers/suggest`);
      S.turnMarks = r.speakers.marks;
      applyTurnMarks();
      if (hasAnalysis) {
        resetAnalysis();
        $('#step-results').hidden = true;
      }
      renderSpeakers();
      renderSplitUi();
      loadRuns();
      setSaveStatus(r.suggested ? `已加入 ${r.suggested} 個建議` : '影片說明裡沒有可用的時間表（沒有點名候選人的時間）');
    } catch (err) {
      setSaveStatus(`產生建議失敗：${err.message}`, true);
    }
  };
  if (hasAnalysis) {
    pendingEdit = go;
    $('#edit-confirm').hidden = false;
  } else go();
});

// 重新找候選人（例如建立這筆之後才設定了 OpenRouter 金鑰）：伺服器把找到的併進這筆，你加的候選人和標的換人點都保留
$('#rediscover').addEventListener('click', () => {
  if (!canEditSpeakers()) return;
  if (S.analyzing) return setSaveStatus('分析進行中，請先取消分析再改講者', true);
  const hasAnalysis = S.labels.size > 0 || S.partial || analysisStatus() === 'done';
  const go = async () => {
    const runId = S.runId;
    const btn = $('#rediscover');
    btn.disabled = true;
    setSaveStatus('重新找候選人中…（影片標題、說明和逐字稿開頭會送到 OpenRouter）');
    try {
      await flushSave();
      const r = await api('POST', `/api/runs/${runId}/speakers/rediscover`);
      if (S.runId !== runId) return; // 使用者已經看別的分析
      const before = JSON.stringify([S.candidates, S.turnMarks]);
      S.candidates = r.speakers.candidates.map((c) => ({ id: c.id, number: c.number ?? null, name: c.name }));
      S.moderator = r.speakers.moderator ?? null;
      S.turnMarks = r.speakers.marks;
      applyTurnMarks();
      if (hasAnalysis && r.run.stages.analysis?.status === 'pending') {
        resetAnalysis(); // 講者變了，伺服器已經把分析作廢
        $('#step-results').hidden = true;
      }
      renderSpeakers();
      renderSplitUi();
      loadRuns();
      const changed = before !== JSON.stringify([S.candidates, S.turnMarks]);
      setSaveStatus(
        !changed
          ? '沒有找到新的候選人，也沒有新的建議'
          : `已加入 ${r.addedCandidates} 位候選人；影片說明目前有 ${r.suggested} 個建議換人點${r.skippedCandidates ? `（還有 ${r.skippedCandidates} 位放不下，最多 12 位）` : ''}`
      );
    } catch (err) {
      setSaveStatus(`重新找候選人失敗：${err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  };
  if (hasAnalysis) {
    pendingEdit = go;
    $('#edit-confirm').hidden = false;
  } else go();
});

// 候選人編輯
let editingCand = null;
$('#cand-chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cand]');
  if (!b || !canEditSpeakers()) return;
  editingCand = b.dataset.cand === 'new' ? null : b.dataset.cand;
  const c = S.candidates.find((x) => x.id === editingCand);
  $('#cf-name').value = c?.name ?? '';
  $('#cf-number').value = c?.number ?? '';
  $('#cf-del').hidden = !c;
  $('#cand-form').hidden = false;
  $('#cf-name').focus();
});
$('#cf-cancel').addEventListener('click', () => ($('#cand-form').hidden = true));
$('#cand-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#cf-name').value.trim().slice(0, 40);
  if (!name) return $('#cf-name').focus();
  const n = Number($('#cf-number').value);
  const number = Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
  const id = editingCand;
  $('#cand-form').hidden = true;
  editAssignment(() => {
    if (id) Object.assign(S.candidates.find((x) => x.id === id), { name, number });
    else {
      const next = Math.max(0, ...S.candidates.map((c) => Number(/^c(\d+)$/.exec(c.id)?.[1]) || 0)) + 1;
      S.candidates.push({ id: `c${next}`, number, name });
    }
  });
});
$('#cf-del').addEventListener('click', () => {
  const id = editingCand;
  $('#cand-form').hidden = true;
  if (!id) return;
  // 這位候選人的標記改成主持人
  editAssignment(() => {
    S.candidates = S.candidates.filter((c) => c.id !== id);
    S.turnMarks = S.turnMarks.map((m) => (m.speaker === id ? { cue: m.cue, speaker: MOD } : m));
  });
});

/* ---------- 步驟 3：分析 ---------- */

// 分析用的講者：建議略過的 cue 一律當成 'trimmed'，不是候選人，所以不會被送去分類
const analysisSpeakers = () => S.speakers.map((sp, i) => (S.cues[i]?.trimmed ? 'trimmed' : sp));

function contextFor(sents, s) {
  const k = S.config?.contextBefore ?? 4;
  return sents.slice(Math.max(0, s.idx - k), s.idx).map((p) => `${who(p.speaker).label}：${p.text}`);
}

function renderAnalyzeInfo() {
  const sents = buildSentences(S.cues, analysisSpeakers());
  const ids = new Set(cands().map((c) => c.id));
  const items = sents.filter((s) => ids.has(s.speaker));
  const chars = items.reduce((n, s) => n + s.text.length + contextFor(sents, s).join('').length, 0);
  const tokens = Math.round(chars * 1.3 + items.length * 520 + S.cues.length * 560); // 最後一項：先請 Jev 找出每個 cue 後面是不是句尾
  const usd = (tokens / 1e6) * 0.042;
  const skipped = sents.filter((s) => s.speaker === 'trimmed').length; // AI 建議略過的內容
  $('#analyze-info').textContent = `候選人發言共 ${items.length} 句，主持人等其他 ${sents.length - items.length - skipped} 句不分析${
    skipped ? `，AI 建議略過的內容 ${skipped} 句也不分析` : ''
  }（句數是粗估，實際依 Jev 找出的句尾而定）。粗估約 ${(tokens / 1e4).toFixed(1)} 萬 token，約 US$${usd < 0.01 ? '0.01 以下' : usd.toFixed(2)}；分析前會多花約 1 分鐘找出句子結尾。`;
  const ok = S.split.state === 'ok';
  if (!ok) $('#analyze-info').textContent = S.split.state === 'running' ? '講者切分完成後才能分析。' : '需要先成功切分講者才能分析。';
  $('#analyze').disabled = !items.length || !ok || S.analyzing;
}

function resetAnalysis() {
  stopAnalysisPoll();
  S.analyzing = false;
  S.partial = false;
  $('#progress').hidden = true;
  S.sentences = [];
  S.units = null;
  S.ends = null;
  S.marks = null;
  S.labels.clear();
  S.overrides.clear();
  S.links.clear();
  S.meta = null;
  S.stale = false;
}
function markStale() {
  if (S.labels.size) {
    S.stale = true;
    renderResults();
  }
}
function progress(done, total, text) {
  const p = $('#progress');
  p.hidden = false;
  $('i', p).style.width = `${total ? (done / total) * 100 : 0}%`;
  $('span', p).textContent = text;
}

// ---- 分析：伺服器上的背景工作。網頁只負責啟動、取消，和定時讀狀態來顯示 ----
let analysisPoll = null;
const stopAnalysisPoll = () => (clearInterval(analysisPoll), (analysisPoll = null));

// 這份分析用的句子單位：存檔裡的版本與句尾機率（舊檔沒有 units，是第 1 版）；還沒有分析時，逐字稿有標點就用第 3 版估算，沒有就用第 1 版
let punctCache = { cues: null, has: false };
const transcriptHasPunctuation = () => {
  if (punctCache.cues !== S.cues) punctCache = { cues: S.cues, has: hasSentencePunctuation((S.cues || []).map((c) => c.text).join('')) };
  return punctCache.has;
};
const unitOpts = () => {
  if (S.units === 2 && S.ends) return { version: 2, ends: S.ends, marks: S.marks ?? undefined };
  if (S.units === 3 || (S.units === null && transcriptHasPunctuation())) return { version: 3 };
  return {};
};
const currentSentences = () => buildSentences(S.cues, analysisSpeakers(), unitOpts());
const analysisExpected = () => {
  const ids = new Set(cands().map((c) => c.id));
  return currentSentences().filter((s) => ids.has(s.speaker)).length;
};

function applyAnalysis(a) {
  S.labels = new Map(a.labels);
  S.links = new Map(a.links);
  S.overrides = new Map(a.overrides);
  S.meta = a.meta;
  S.partial = a.complete === false; // 舊版網頁存的檔沒有 complete，視為完成
  S.units = a.units ?? 1;
  S.ends = a.ends ?? null;
  S.marks = a.marks ?? null;
  S.sentences = currentSentences();
  if (S.marks) renderSpeakers(); // 逐字稿清單在每個 cue 後面顯示 Jev 預測的標點
  if (!cands().some((c) => c.id === S.activeCand)) S.activeCand = cands()[0]?.id;
}

function showAnalysisProgress(p) {
  if (!p?.total) return progress(0, 1, '分析開始中…');
  const text = p.phase === 'link' ? `配對質疑與回應 ${p.done} / ${p.total}` : `分類中 ${p.done} / ${p.total} 句（可以關掉網頁，伺服器會繼續跑）`;
  progress(p.done, p.total, text);
}

// 讀這一筆目前的狀態並顯示；還在跑就繼續定時讀
async function syncAnalysis(runId, { scroll = false } = {}) {
  // 先問伺服器記憶體裡的進度（不讀任何檔案）；還在跑就只更新進度條，不在跑才載入完整的分析
  let live = null;
  try {
    live = await api('GET', `/api/runs/${runId}/progress`);
  } catch {}
  if (S.runId !== runId) return; // 使用者已經看別的分析：不要動畫面
  if (live?.running && live.stage === 'analysis') {
    S.analyzing = true;
    $('#analyze').disabled = true;
    showAnalysisProgress(live.progress);
    const r = S.runs.find((x) => x.id === runId);
    if (r?.stages?.analysis && r.stages.analysis.status !== 'running') r.stages.analysis = { ...r.stages.analysis, status: 'running' };
    renderRuns();
    if (!analysisPoll) analysisPoll = setInterval(() => syncAnalysis(runId), 1500);
    return;
  }
  let g;
  try {
    g = await api('GET', `/api/runs/${runId}`);
  } catch {
    return;
  }
  if (S.runId !== runId) return;
  const r = S.runs.find((x) => x.id === runId);
  if (r) r.stages = g.run.stages;
  const st = g.run.stages.analysis || { status: 'pending' };
  const err = $('#analyze-error');
  if (st.status === 'running') {
    // 步驟剛標成 running、記憶體裡還沒有進度的空檔（或別的步驟在跑）：照舊顯示並繼續輪詢
    S.analyzing = true;
    $('#analyze').disabled = true;
    showAnalysisProgress(st.progress);
    renderRuns();
    if (!analysisPoll) analysisPoll = setInterval(() => syncAnalysis(runId), 1500);
    return;
  }
  const wasRunning = S.analyzing;
  stopAnalysisPoll();
  S.analyzing = false;
  $('#progress').hidden = true;
  err.textContent = st.status === 'failed' ? `分析中斷：${st.error || ''}` : '';
  if (g.analysis) applyAnalysis(g.analysis);
  if (S.labels.size) {
    $('#step-results').hidden = false;
    renderResults();
    if (scroll && wasRunning) $('#step-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  renderAnalyzeInfo();
  renderRuns();
}

async function startAnalysis(mode) {
  if (!S.runId) return;
  const runId = S.runId;
  const err = $('#analyze-error');
  err.textContent = '';
  $('#analyze').disabled = true;
  try {
    await api('POST', `/api/runs/${runId}/analysis`, { mode });
    if (mode === 'restart') {
      resetAnalysis();
      renderSpeakers(); // 清掉舊的標點
      $('#step-results').hidden = true;
    }
    S.stale = false;
    await syncAnalysis(runId, { scroll: true });
  } catch (e) {
    err.textContent = e.message;
    renderAnalyzeInfo();
  }
}
async function cancelAnalysisRun() {
  if (!S.runId) return;
  try {
    await api('POST', `/api/runs/${S.runId}/analysis/cancel`);
  } catch (e) {
    $('#analyze-error').textContent = e.message;
  }
}
$('#analyze').addEventListener('click', () => startAnalysis('restart'));

/* ---------- 步驟 4：結果 ---------- */

function stats(cid) {
  const mine = S.sentences.filter((s) => s.speaker === cid && S.labels.has(s.id));
  const n = Object.fromEntries(FN.map((f) => [f, 0]));
  let policy = 0;
  let character = 0;
  let evidence = 0;
  let promises = 0;
  for (const s of mine) {
    const l = S.labels.get(s.id);
    const f = eff(s.id);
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

function quote(s, extra = '') {
  const l = S.labels.get(s.id);
  const f = eff(s.id);
  return `<div class="quote" style="--k:${FN_VAR[f]}"><p>${esc(s.display ?? s.text)}</p><div class="meta">
    <button class="ts" type="button" data-seek="${s.start}">${fmtTime(s.start)}</button>${extra}
    ${l?.isPromise > 0.6 ? '<span class="pill">承諾</span>' : ''}${l?.hasEvidence > 0.5 ? '<span class="pill">有具體證據</span>' : ''}
  </div></div>`;
}

function renderResults() {
  const box = $('#results');
  if (!S.labels.size) return;
  const cs = cands();
  const low = S.config?.lowConfidence ?? 0.5;
  const sentById = new Map(S.sentences.map((s) => [s.id, s]));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  const key = FN.map((f) => `<span><i style="--k:${FN_VAR[f]}"></i>${L('function', f)}</span>`).join('');
  const comp = cs
    .map((c) => {
      const st = stats(c.id);
      const segs = FN.filter((f) => st.n[f])
        .map(
          (f) =>
            `<span class="${f}" style="--k:${FN_VAR[f]};flex:${st.n[f]}" title="${L('function', f)} ${st.n[f]} 句">${L(
              'function',
              f
            )} ${pct(st.n[f], st.total)}%</span>`
        )
        .join('');
      return `<div class="comp-name">${badge(c.id)}</div><div class="stack" role="img" aria-label="${esc(c.label)}：${FN.map(
        (f) => `${L('function', f)} ${st.n[f]} 句`
      ).join('，')}">${segs}</div>
      <div class="comp-meta"><span>共 ${st.total} 句</span><span>${FN.map((f) => `${L('function', f)} ${st.n[f]}`).join('、')}</span>
        <span>實質發言中政策 ${pct(st.policy, st.substantive)}%、人格 ${pct(st.character, st.substantive)}%</span>
        <span>附具體證據 ${pct(st.evidence, st.substantive)}%</span><span>承諾 ${st.promises} 項</span></div>`;
    })
    .join('');

  // 誰攻擊誰
  const targets = [...cs.map((c) => c.id), 'other_actor'];
  const matrixRows = cs
    .map((a) => {
      const cells = targets
        .map((t) => {
          if (t === a.id) return '<td class="num">—</td>';
          const n = S.sentences.filter((s) => s.speaker === a.id && eff(s.id) === 'attack' && S.labels.get(s.id)?.target === t).length;
          return `<td class="num${n ? ' hot' : ''}">${n}</td>`;
        })
        .join('');
      return `<tr><th scope="row">${badge(a.id)}</th>${cells}</tr>`;
    })
    .join('');
  const matrix = `<div class="scroll-x"><table class="matrix"><thead><tr><th>攻擊者 ＼ 對象</th>${cs
    .map((c) => `<th>${badge(c.id)}</th>`)
    .join('')}<th>非候選人</th></tr></thead><tbody>${matrixRows}</tbody></table></div>`;

  // 候選人檔案
  const cur = cs.find((c) => c.id === S.activeCand) ? S.activeCand : cs[0]?.id;
  const ptabs = cs
    .map((c) => `<button type="button" data-cand="${c.id}" aria-pressed="${c.id === cur}">${badge(c.id)}</button>`)
    .join('');
  const mine = S.sentences.filter((s) => s.speaker === cur && S.labels.has(s.id));
  const platform = mine.filter((s) => {
    const l = S.labels.get(s.id);
    return (eff(s.id) === 'acclaim' && l.topic === 'policy') || l.isPromise > 0.6;
  });
  const attacksOn = S.sentences.filter((s) => eff(s.id) === 'attack' && S.labels.get(s.id)?.target === cur);
  const repliesTo = new Map();
  for (const [def, att] of S.links) {
    if (sentById.get(def)?.speaker !== cur || eff(def) !== 'defense') continue;
    if (!repliesTo.has(att)) repliesTo.set(att, []);
    repliesTo.get(att).push(sentById.get(def));
  }
  const unlinked = mine.filter((s) => eff(s.id) === 'defense' && !S.links.has(s.id));
  const replyHtml = (d) => {
    const t = S.labels.get(d.id).defenseType;
    return `<div class="reply"><span class="tag">${t && t !== 'not_defense' ? L('defense', t) : '回應'}</span>${esc(
      d.text
    )} <button class="ts" type="button" data-seek="${d.start}">${fmtTime(d.start)}</button></div>`;
  };
  const profile = `<div class="profile">
    <div><h4>政見與承諾（${platform.length}）</h4>${platform.map((s) => quote(s)).join('') || '<p class="empty">沒有分到這一類的句子。</p>'}</div>
    <div><h4>受到的質疑與他的回應（${attacksOn.length}）</h4>${
      attacksOn
        .map((a) => {
          const rs = repliesTo.get(a.id) || [];
          return quote(a, badge(a.speaker)) + (rs.length ? rs.map(replyHtml).join('') : '<p class="noreply">沒有找到直接回應</p>');
        })
        .join('') || '<p class="empty">沒有其他候選人點名質疑他。</p>'
    }
    ${unlinked.length ? `<h4 style="margin-top:20px">沒有配對到特定質疑的回應（${unlinked.length}）</h4>${unlinked.map(replyHtml).join('')}` : ''}</div>
  </div>`;

  // 逐句清單
  const f = S.filter;
  const rows = S.sentences
    .filter((s) => S.labels.has(s.id))
    .filter((s) => (f.cand === 'all' || s.speaker === f.cand) && (f.fn === 'all' || eff(s.id) === f.fn))
    .filter((s) => !f.low || S.labels.get(s.id).functionConfidence < low)
    .map((s) => {
      const l = S.labels.get(s.id);
      const fn = eff(s.id);
      const conf = l.functionConfidence;
      const showTarget = fn === 'attack' || fn === 'defense';
      const target = !showTarget ? '' : l.target === 'other_actor' ? '非候選人' : l.target === 'none' ? '' : badge(l.target);
      const linked = S.links.get(s.id);
      return `<tr>
        <td><button class="ts" type="button" data-seek="${s.start}">${fmtTime(s.start)}</button></td>
        <td>${badge(s.speaker, false)}</td>
        <td class="sent-text">${esc(s.display ?? s.text)}${
          linked && sentById.get(linked) ? `<div class="hint" style="margin:4px 0 0">回應：${esc(sentById.get(linked).text)}</div>` : ''
        }</td>
        <td><select class="fn-select" data-override="${s.id}" style="--k:${FN_VAR[fn]}" aria-label="修正分類">${FN.map(
          (x) => `<option value="${x}"${x === fn ? ' selected' : ''}>${L('function', x)}</option>`
        ).join('')}</select>${S.overrides.has(s.id) ? '<div class="hint" style="margin:2px 0 0">已手動修正</div>' : ''}</td>
        <td class="num${conf < low ? ' low' : ''}" title="${conf < low ? '信心偏低，建議複查' : ''}">${Math.round(conf * 100)}%</td>
        <td>${fn === 'other' ? '' : L('topic', l.topic)}</td>
        <td>${target}</td>
        <td>${fn === 'defense' && l.defenseType !== 'not_defense' ? L('defense', l.defenseType) : ''}</td>
      </tr>`;
    })
    .join('');
  const lowCount = [...S.labels.values()].filter((l) => l.functionConfidence < low).length;

  box.innerHTML = `
    <h2>分析結果</h2>
    ${S.stale ? '<div class="stale">講者切分在分析後有更動，下面是舊的結果。<button class="btn small ghost" type="button" data-rerun>重新分析</button></div>' : ''}
    ${S.partial ? `<div class="stale">分析還沒完成：已分析 ${S.labels.size} / ${analysisExpected()} 句，下面是目前的部分結果。<button class="btn small primary" type="button" data-continue>接續分析</button><button class="btn small ghost" type="button" data-restart>從第 1 批重跑</button></div>` : ''}
    <p class="hint">${[
      S.meta?.mode === 'mock' ? '模擬模式：用關鍵字粗略分類，只用來測試介面，設定 TYPESAFE_API_KEY 後才會呼叫 Jev' : `模型 ${esc(S.meta?.model || '')}`,
      lowCount ? `有 ${lowCount} 句信心低於 ${Math.round(low * 100)}%，建議在逐句清單複查` : '',
    ].filter(Boolean).join('。')}。</p>

    <h3>每位候選人的發言組成</h3>
    <div class="key">${key}</div>
    <div class="comp">${comp}</div>

    <h3>誰攻擊誰</h3>
    ${matrix}

    <h3>候選人檔案</h3>
    <div class="ptabs">${ptabs}</div>
    ${profile}

    <h3>逐句清單</h3>
    <div class="filters">
      <select data-filter="cand" aria-label="篩選候選人"><option value="all">全部候選人</option>${cs
        .map((c) => `<option value="${c.id}"${f.cand === c.id ? ' selected' : ''}>${esc(c.label)}</option>`)
        .join('')}</select>
      <select data-filter="fn" aria-label="篩選類別"><option value="all">全部類別</option>${FN.map(
        (x) => `<option value="${x}"${f.fn === x ? ' selected' : ''}>${L('function', x)}</option>`
      ).join('')}</select>
      <label><input type="checkbox" data-filter="low"${f.low ? ' checked' : ''}> 只看信心偏低</label>
    </div>
    <div class="scroll-x"><table>
      <thead><tr><th>時間</th><th>講者</th><th>句子</th><th>類別</th><th>信心</th><th>主題</th><th>對象</th><th>防禦方式</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" class="empty">沒有符合條件的句子。</td></tr>'}</tbody>
    </table></div>

    <div class="exports">
      <button class="btn ghost" type="button" data-export="csv">下載 CSV</button>
      <button class="btn ghost" type="button" data-export="json">下載 JSON</button>
    </div>`;
}

$('#results').addEventListener('click', (e) => {
  const s = e.target.closest('[data-seek]');
  if (s) {
    seek(Number(s.dataset.seek));
    if (S.source?.videoId) $('#player-wrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const c = e.target.closest('[data-cand]');
  if (c) {
    S.activeCand = c.dataset.cand;
    return renderResults();
  }
  if (e.target.closest('[data-rerun]')) return startAnalysis('restart');
  if (e.target.closest('[data-continue]')) return startAnalysis('continue');
  if (e.target.closest('[data-restart]')) return startAnalysis('restart');
  const x = e.target.closest('[data-export]');
  if (x) exportData(x.dataset.export);
});
$('#results').addEventListener('change', (e) => {
  const o = e.target.closest('[data-override]');
  if (o) {
    const id = o.dataset.override;
    if (o.value === S.labels.get(id)?.function) S.overrides.delete(id);
    else S.overrides.set(id, o.value);
    saveAnalysisSoon();
    return renderResults();
  }
  const fl = e.target.closest('[data-filter]');
  if (fl) {
    S.filter[fl.dataset.filter] = fl.type === 'checkbox' ? fl.checked : fl.value;
    renderResults();
  }
});

function exportData(kind) {
  const rows = S.sentences.map((s) => {
    const l = S.labels.get(s.id) || {};
    return {
      id: s.id,
      start: +s.start.toFixed(2),
      speaker: who(s.speaker).label,
      text: s.text,
      function: eff(s.id) ?? '',
      function_model: l.function ?? '',
      confidence: l.functionConfidence != null ? +l.functionConfidence.toFixed(3) : '',
      topic: l.topic ?? '',
      target: l.target ? (l.target.startsWith('c') ? who(l.target).label : l.target) : '',
      defense_type: l.defenseType ?? '',
      has_evidence: l.hasEvidence != null ? +l.hasEvidence.toFixed(3) : '',
      is_promise: l.isPromise != null ? +l.isPromise.toFixed(3) : '',
      responds_to: S.links.get(s.id) ?? '',
    };
  });
  let blob;
  let name;
  if (kind === 'json') {
    blob = new Blob([JSON.stringify({ source: S.source, candidates: cands(), meta: S.meta, sentences: rows }, null, 2)], {
      type: 'application/json',
    });
    name = 'debate-analysis.json';
  } else {
    const cols = Object.keys(rows[0] || {});
    const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
    blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    name = 'debate-analysis.csv';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- 啟動 ---------- */

// 重新打開一筆存好的分析：從磁碟還原畫面，完全不呼叫模型、不連網
async function openRun(id) {
  const g = await api('GET', `/api/runs/${id}`);
  const { run, transcript, speakers, analysis } = g;
  splitAbort?.abort();
  clearInterval(splitTimer);
  S.runId = id;
  resetAnalysis();
  if (!transcript) {
    // 逐字稿還沒抓到：先切過去，讓使用者按「從這一步繼續」
    S.cues = S.rawCues = [];
    S.candidates = [];
    S.speakers = [];
    $('#step-speakers').hidden = $('#step-analyze').hidden = $('#step-results').hidden = true;
    return renderRuns();
  }
  S.source = { videoId: transcript.videoId ?? run.source.videoId, title: transcript.title || run.source.title, lang: transcript.lang, auto: transcript.auto, via: transcript.via };
  S.rawCues = transcript.cues;
  S.cues = transcript.cues;
  S.fixedSpeakers = run.source.kind === 'sample' && speakers ? speakers.speakers : null;
  if (speakers) {
    S.candidates = speakers.candidates.map((c) => ({ id: c.id, number: c.number ?? null, name: c.name }));
    S.moderator = speakers.moderator ?? null;
    S.segments = speakers.segments || [];
    S.speakers = speakers.speakers;
    S.corrections = speakers.corrections || [];
    // 舊的紀錄（模型切分）沒有 marks：從每個 cue 的講者與略過算出換人點，第一次改動時存下來
    S.turnMarks = S.fixedSpeakers ? [] : speakers.marks ?? marksFromSpeakers(speakers.speakers, trimmedFlags(speakers.segments, speakers.speakers.length));
    S.warning = null;
    S.cues = markTrimmed(applyCorrections(S.rawCues, S.corrections), S.segments);
    S.split = { state: 'ok', error: '' };
  } else {
    S.candidates = [];
    S.turnMarks = [];
    S.warning = null;
    S.moderator = null;
    S.segments = [];
    S.speakers = new Array(S.cues.length).fill(MOD);
    S.corrections = [];
    S.split = { state: 'idle', error: '' };
  }
  renderPlayer();
  renderSpeakers();
  renderSplitUi();
  $('#step-speakers').hidden = false;
  $('#step-analyze').hidden = false;
  if (run.stages.analysis?.status === 'running') {
    $('#step-results').hidden = true;
    syncAnalysis(id); // 伺服器還在跑：顯示即時進度
  } else if (analysis && speakers) {
    applyAnalysis(analysis);
    S.activeCand = cands()[0]?.id;
    $('#step-results').hidden = false;
    renderResults();
    $('#analyze-error').textContent = run.stages.analysis?.status === 'failed' ? `分析中斷：${run.stages.analysis.error || ''}` : '';
  } else $('#step-results').hidden = true;
  renderRuns();
  $('#step-speakers').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

loadRuns();
fetch('/api/config')
  .then((r) => r.json())
  .then((c) => {
    S.config = c;
    const m = $('#mode');
    m.textContent = c.mode === 'jev' ? `Jev 已連線：${c.model}` : '模擬模式（未設定 API 金鑰）';
    m.className = `mode ${c.mode === 'jev' ? 'live' : 'mock'}`;
  })
  .catch(() => ($('#mode').textContent = '連不到後端'));
