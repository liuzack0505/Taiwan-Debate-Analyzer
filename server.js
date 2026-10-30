import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 讀取 .env（不需額外套件）
const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(here, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const { default: express } = await import('express');
const { parseVideoId } = await import('./lib/youtube.js');
const { buildTranscript } = await import('./lib/source.js');
const runs = await import('./lib/runs.js');
const { isMock, MODEL } = await import('./lib/jev.js');
const { startAnalysis, cancelAnalysis } = await import('./lib/analysis.js');
const { identifyCandidates, hasKey, modelName, SpeakerError, MOD, OTHER, SKIP, validateMarks, segmentsFromMarks, speakersFromMarks, trimmedSeconds, trimmedFlags, marksFromSpeakers, suggestMarks, mergeSuggestedMarks, mergeCandidates } = await import('./lib/speakers.js');
const { getVideoMeta } = await import('./lib/videometa.js');
const { LOW_CONFIDENCE, CONTEXT_BEFORE, MAX_LINK_CANDIDATES, FUNCTION_LABELS, TOPIC_LABELS, DEFENSE_LABELS } =
  await import('./lib/questions.js');

const app = express();
app.use(express.json({ limit: '8mb' }));
if (process.argv.includes('--dev') || process.env.DEV_RELOAD === '1') {
  (await import('./lib/devreload.js')).devReload(app, path.join(here, 'public')); // npm run dev：public/ 有變動就讓開著的頁面重新載入
  console.log('開發模式：程式或網頁檔案改了會自動重新載入');
}
app.use(express.static(path.join(here, 'public')));

app.get('/api/config', (req, res) =>
  res.json({
    mode: isMock() ? 'mock' : 'jev',
    speakers: { available: hasKey(), model: hasKey() ? modelName() : null },
    model: isMock() ? null : MODEL,
    lowConfidence: LOW_CONFIDENCE,
    contextBefore: CONTEXT_BEFORE,
    maxLinkCandidates: MAX_LINK_CANDIDATES,
    labels: { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS },
  })
);

// 耗時的工作（語音轉文字、LLM 切分講者）用 NDJSON 串流回報進度；沒帶 Accept 的呼叫仍是一次性 JSON。
// 用戶端中斷連線就取消。work(body, { signal, onProgress }) 回傳最後結果。
const streamed = (work) => async (req, res) => {
  const stream = (req.get('accept') || '').includes('application/x-ndjson');
  const ac = new AbortController();
  res.on('close', () => !res.writableFinished && ac.abort());
  const status = (e) => (e.status && e.status < 600 ? e.status : 500);
  if (!stream) {
    try {
      return res.json(await work(req.body, { signal: ac.signal, onProgress: () => {} }));
    } catch (e) {
      console.error(e);
      return res.status(status(e)).json({ error: e.message });
    }
  }
  res.type('application/x-ndjson');
  res.flushHeaders();
  const send = (o) => !res.writableEnded && res.write(JSON.stringify(o) + '\n');
  try {
    send({ type: 'result', data: await work(req.body, { signal: ac.signal, onProgress: (p) => send({ type: 'progress', ...p }) }) });
  } catch (e) {
    if (!ac.signal.aborted) console.error(e);
    send({ type: 'error', error: e.message, status: status(e) });
  }
  res.end();
};

// ---- 分析紀錄（data/<uuid>/）----

const runRoute = (fn, okStatus = 200) => async (req, res) => {
  try {
    res.status(okStatus).json(await fn(req));
  } catch (e) {
    if (!(e instanceof runs.RunError)) console.error(e);
    res.status(e.status && e.status < 600 ? e.status : 500).json({ error: e.message });
  }
};
const badBody = (m) => new runs.RunError(m, 400);
const isPair = (x, ...types) => Array.isArray(x) && x.length === 2 && x.every((v, k) => typeof v === types[k] || (types[k] === 'object' && v && typeof v === 'object'));

app.post('/api/runs', runRoute(async (req) => ({ run: await runs.createRun({ source: req.body?.source, candidates: req.body?.candidates }) })));
app.get('/api/runs', runRoute(async () => ({ runs: await runs.listRuns() })));
// 進行中的進度，只讀記憶體、不碰檔案（網頁輪詢用）
app.get('/api/runs/:id/progress', runRoute((req) => {
  if (!runs.isRunId(req.params.id)) throw badBody('不合法的分析編號');
  return runs.liveProgress(req.params.id);
}));
app.get('/api/runs/:id', runRoute((req) => runs.getRun(req.params.id)));

// 貼上的逐字稿／範例資料：逐字稿由瀏覽器給，存下來並把「抓逐字稿」標成完成
app.put(
  '/api/runs/:id/transcript',
  runRoute(async (req) => {
    const b = req.body || {};
    if (!Array.isArray(b.cues) || !b.cues.length || b.cues.length > 20000) throw badBody('cues 需為 1–20000 筆');
    if (!b.cues.every((c) => typeof c?.text === 'string' && Number.isFinite(c.start) && (c.end === undefined || Number.isFinite(c.end)))) throw badBody('cues 格式不對');
    const title = typeof b.title === 'string' ? b.title.slice(0, 300) : undefined;
    const data = { title, lang: b.lang ?? null, auto: b.auto ?? null, via: typeof b.via === 'string' ? b.via : null, cues: b.cues };
    return { run: await runs.completeStage(req.params.id, 'transcript', data, { source: title ? { title } : {} }) };
  })
);

// 講者標記（使用者標記換人點）：存下候選人和 marks，由伺服器算出每個 cue 的講者與段落；存了就等於重做這一步，之後的分析結果會作廢
// （網頁在改動已完成的分析前會先請使用者確認）。範例資料自帶候選人和講者（body 是 { speakers, candidates }），只有來源是 sample 的分析可以這樣做
const MAX_SAVED_CANDIDATES = 12;
function cleanCandidates(list) {
  if (!Array.isArray(list) || list.length > MAX_SAVED_CANDIDATES) throw badBody('candidates 格式不對');
  const seen = new Set();
  return list.map((c) => {
    const name = typeof c?.name === 'string' ? c.name.trim().slice(0, 40) : '';
    if (typeof c?.id !== 'string' || !/^[\w-]{1,20}$/.test(c.id) || [MOD, OTHER, SKIP].includes(c.id) || seen.has(c.id) || !name) throw badBody('candidates 格式不對');
    seen.add(c.id);
    const num = Number(c.number);
    return { id: c.id, number: Number.isInteger(num) && num >= 1 && num <= 99 ? num : null, name };
  });
}
// 算出要存的講者結果。saved：這筆原本存的（保留舊的 corrections、meta 等）
function assignment({ candidates, marks, cues, saved = {} }) {
  let clean;
  try {
    clean = validateMarks(marks, { n: cues.length, speakerIds: candidates.map((c) => c.id) });
  } catch (e) {
    throw badBody(e.message);
  }
  const segments = segmentsFromMarks(clean, candidates, cues);
  return {
    manual: true,
    tier: saved.tier ?? null,
    candidates,
    moderator: saved.moderator ?? null,
    marks: clean,
    segments,
    speakers: speakersFromMarks(clean, cues.length),
    corrections: saved.corrections ?? [],
    trimmedSeconds: trimmedSeconds(segments),
    usedMeta: saved.usedMeta ?? false,
    meta: saved.meta ?? null,
  };
}
// 講者與段落都沒變（例如只是確認了建議的標記）就只更新檔案，不讓已完成的分析作廢
const sameAssignment = (a, b) =>
  JSON.stringify([a?.speakers, a?.segments, (a?.candidates || []).map((c) => [c.id, c.name, c.number])]) ===
  JSON.stringify([b.speakers, b.segments, b.candidates.map((c) => [c.id, c.name, c.number])]);
async function save(id, got, data, candidates) {
  if (got.speakers && got.run.stages.speakers?.status === 'done' && sameAssignment(got.speakers, data)) {
    await runs.updateStageFile(id, 'speakers', () => data);
    return (await runs.getRun(id)).run;
  }
  return runs.completeStage(id, 'speakers', data, { candidates });
}
app.put(
  '/api/runs/:id/speakers',
  runRoute(async (req) => {
    const got = await runs.getRun(req.params.id);
    const b = req.body || {};
    const cues = got.transcript?.cues;
    if (!cues?.length) throw badBody('請先存好逐字稿');
    if (Array.isArray(b.marks)) {
      const candidates = cleanCandidates(b.candidates);
      const data = assignment({ candidates, marks: b.marks, cues, saved: got.speakers || {} });
      return { run: await save(req.params.id, got, data, candidates), speakers: data };
    }
    if (got.run.source.kind !== 'sample') throw new runs.RunError('只有範例資料可以直接寫入講者結果', 403);
    const n = cues.length;
    if (!Array.isArray(b.speakers) || b.speakers.length !== n || !b.speakers.every((x) => typeof x === 'string')) throw badBody('speakers 的筆數要和逐字稿一樣');
    if (!Array.isArray(b.candidates) || b.candidates.length > 12 || !b.candidates.every((c) => typeof c?.id === 'string' && typeof c?.name === 'string')) throw badBody('candidates 格式不對');
    const candidates = b.candidates.map((c) => ({ id: c.id, number: c.number ?? null, name: c.name.slice(0, 40) }));
    const data = { model: 'sample', tier: null, candidates, moderator: null, segments: [], speakers: b.speakers, corrections: [], trimmedSeconds: 0, usedMeta: false, meta: null };
    return { run: await runs.completeStage(req.params.id, 'speakers', data, { candidates }) };
  })
);

// 從影片說明的時間表重新產生建議的換人點：使用者自己標的（沒有 suggested）一律保留，舊的建議換成新的；
// 新建議落在使用者標過的 cue 上就不用
app.post(
  '/api/runs/:id/speakers/suggest',
  runRoute(async (req) => {
    const got = await runs.getRun(req.params.id);
    const cues = got.transcript?.cues;
    const saved = got.speakers;
    if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
    const suggestions = suggestMarks({ description: saved.meta?.description, cues, candidates: saved.candidates, moderator: saved.moderator });
    const marks = mergeSuggestedMarks({ saved, suggestions, cues });
    const data = assignment({ candidates: saved.candidates, marks, cues, saved });
    return { run: await save(req.params.id, got, data, saved.candidates), speakers: data, suggested: marks.filter((m) => m.suggested).length };
  })
);

// 重新找候選人和建議的換人點（例如建立這筆之後才設定了 OpenRouter 金鑰）：重讀影片說明、重新找候選人，
// 併進這筆已存的結果，只增不減——使用者加的／改的候選人和自己標的換人點都保留。任何失敗都不動這筆
app.post(
  '/api/runs/:id/speakers/rediscover',
  runRoute(async (req) => {
    const got = await runs.getRun(req.params.id);
    const cues = got.transcript?.cues;
    const saved = got.speakers;
    if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
    if (got.run.source.kind === 'sample') throw new runs.RunError('範例資料自帶候選人和講者，不能重新找', 403);
    if (got.run.stages.analysis?.status === 'running') throw new runs.RunError('分析進行中，請先取消分析再改講者', 409);
    if (!hasKey()) throw new runs.RunError('沒有設定 OPENROUTER_API_KEY：請在 .env 設定後重新啟動伺服器，再按一次', 409);
    const videoId = got.run.source.videoId;
    const fresh = videoId ? await getVideoMeta(videoId) : null; // 抓不到就用原本存的
    const meta = fresh ?? (saved.meta ? { title: saved.meta.title, description: saved.meta.description } : null);
    let found;
    try {
      found = await identifyCandidates({ meta, cues });
    } catch (e) {
      if (e instanceof SpeakerError) throw new runs.RunError(e.message, 502);
      throw e;
    }
    const merged = mergeCandidates(saved.candidates, found.candidates);
    const moderator = saved.moderator ?? found.moderator;
    const suggestions = suggestMarks({ description: meta?.description, cues, candidates: merged.candidates, moderator });
    const marks = mergeSuggestedMarks({ saved, suggestions, cues });
    const data = assignment({
      candidates: merged.candidates,
      marks,
      cues,
      saved: {
        ...saved,
        tier: saved.tier ?? found.tier,
        moderator,
        usedMeta: Boolean(meta) || saved.usedMeta,
        meta: meta ? { title: meta.title, description: String(meta.description || '').slice(0, 10000) } : saved.meta,
      },
    });
    return {
      run: await save(req.params.id, got, data, merged.candidates),
      speakers: data,
      addedCandidates: merged.added,
      skippedCandidates: merged.skipped,
      suggested: marks.filter((m) => m.suggested).length,
    };
  })
);

// 分析（Jev 分類）是伺服器上的背景工作：這個請求只負責啟動（回 202），之後網頁只讀狀態，關掉網頁不會影響它。
// mode：'restart'（預設）從第 1 批重跑；'continue' 接續上次失敗或取消後留下的部分結果
app.post(
  '/api/runs/:id/analysis',
  runRoute(async (req) => ({ run: await startAnalysis(req.params.id, { mode: req.body?.mode ?? 'restart' }) }), 202)
);
app.post(
  '/api/runs/:id/analysis/cancel',
  runRoute(async (req) => {
    cancelAnalysis(req.params.id);
    return { cancelling: true };
  }, 202)
);
// 使用者手動改類別：只改 overrides，不收標記結果
app.put(
  '/api/runs/:id/overrides',
  runRoute(async (req) => {
    const o = req.body?.overrides;
    if (!Array.isArray(o) || o.length > 50000 || !o.every((x) => isPair(x, 'string', 'string'))) throw badBody('overrides 格式不對');
    const saved = await runs.updateStageFile(req.params.id, 'analysis', (cur) => (cur ? { ...cur, overrides: o } : undefined));
    if (!saved) throw new runs.RunError('這筆還沒有分析結果', 409);
    return { ok: true };
  })
);

// 來源表單的第一步：讀影片的標題和說明，找出候選人和主持人給使用者確認（不建立紀錄、不下載音訊）。
// 找不到或模型出錯都不擋住：回傳空的清單和原因，使用者可以自己加
app.post(
  '/api/candidates',
  streamed(async (b, { signal }) => {
    const videoId = parseVideoId(b.url);
    if (!videoId) throw Object.assign(new Error('看不出這是 YouTube 影片網址'), { status: 400 });
    const meta = await getVideoMeta(videoId);
    let found = { candidates: [], moderator: null };
    let warning = null;
    if (!meta) warning = '讀不到這部影片的標題和說明，請自己加入候選人';
    else {
      try {
        found = await identifyCandidates({ meta, cues: [], signal });
      } catch (e) {
        if (signal.aborted || !(e instanceof SpeakerError)) throw e;
        warning = e.message;
      }
    }
    return { videoId, title: meta?.title ?? null, candidates: found.candidates, moderator: found.moderator ?? null, warning };
  })
);

// 使用者確認過的候選人 → 存進紀錄的格式（id 依順序給 c1、c2…；名字去空白、不重複、最多 12 位；號次可不填）
function confirmedCandidates(list) {
  if (!Array.isArray(list) || list.length > MAX_SAVED_CANDIDATES) throw badBody('candidates 格式不對');
  const seen = new Set();
  const out = [];
  for (const c of list) {
    const name = typeof c?.name === 'string' ? c.name.trim().slice(0, 40) : '';
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const num = Number(c.number);
    out.push({ id: `c${out.length + 1}`, number: Number.isInteger(num) && num >= 1 && num <= 99 ? num : null, name });
  }
  return out;
}
const cleanModerator = (m) => (typeof m === 'string' && m.trim() ? m.trim().slice(0, 40) : null);

// 取得逐字稿：影片網址（必填）＋選填的對照逐字稿＋使用者確認過的候選人與主持人。
// 沒帶 runId 就建立新的分析，並在第一個進度事件把編號送給網頁（這樣就算後面失敗，網頁也知道是哪一筆）；
// 帶 runId（從這一步繼續）時，網址、對照逐字稿、候選人沒帶的就用紀錄裡存的
app.post(
  '/api/transcript',
  streamed(async (b, o) => {
    let runId = b.runId;
    const got = runId !== undefined ? await runs.getRun(runId) : null;
    const url = b.url ?? got?.run.source.url;
    if (!parseVideoId(url)) throw Object.assign(new Error('看不出這是 YouTube 影片網址'), { status: 400 });
    const reference = b.reference !== undefined ? String(b.reference ?? '') : runId !== undefined ? (await runs.getReference(runId)) ?? '' : '';
    const candidates = b.candidates !== undefined ? confirmedCandidates(b.candidates) : got?.run.candidates ?? [];
    const moderator = b.moderator !== undefined ? cleanModerator(b.moderator) : got?.run.moderator ?? null;
    if (runId === undefined) runId = (await runs.createRun({ source: { kind: 'youtube', url: String(url) }, candidates, moderator })).id;
    if (reference.trim()) await runs.setReference(runId, reference);
    return runs.recordStage(
      runId,
      'transcript',
      async () => {
        o.onProgress({ stage: 'run', runId }); // 這一步已經標成 running 了，網頁此時重抓清單就會看到進行中
        const r = await buildTranscript({ url, reference, candidates, moderator, onProgress: o.onProgress, signal: o.signal });
        if (r.cost) console.log(`語音辨識花費約 US$${r.cost.toFixed(3)}（${r.via}）`);
        const meta = { lang: 'zh', auto: r.via === 'cloud' };
        const data = { videoId: r.videoId, title: r.title, ...meta, via: r.via, cues: r.cues };
        return {
          result: { ...r, ...meta, runId },
          data,
          extra: { source: { videoId: r.videoId, title: r.title, confirmed: true, ...(r.reference ? { reference: r.reference } : {}) }, candidates, ...(moderator ? { moderator } : {}) },
        };
      },
      { signal: o.signal }
    );
  })
);

const MAX_SPEAKER_CUES = 6000;
// 找候選人（只有這一步用模型，幾秒鐘）並依影片說明的時間表產生建議的換人點；講者本身由使用者標記，不呼叫模型。
// 沒有金鑰或找不到候選人也照常完成（候選人是空的，使用者自己加）；warning 說明原因
app.post(
  '/api/speakers',
  streamed(async (b, { signal, onProgress }) => {
    const bad = (m) => Object.assign(new Error(m), { status: 400 });
    if (!Array.isArray(b.cues) || !b.cues.length || b.cues.length > MAX_SPEAKER_CUES) throw bad(`cues 需為 1–${MAX_SPEAKER_CUES} 筆`);
    if (!b.cues.every((c) => typeof c?.text === 'string' && Number.isFinite(c.start))) throw bad('cues 格式不對');
    // reuse：這筆分析在來源表單確認過的候選人與主持人（{ candidates, moderator, confirmed }）。
    // 有確認過的候選人就直接用，不再問模型；確認過但清單是空的（標題和說明已經找過了），只從逐字稿開頭找；舊的紀錄照原本的流程
    const find = async (reuse) => {
      const videoId = typeof b.videoId === 'string' && /^[\w-]{11}$/.test(b.videoId) ? b.videoId : null;
      const meta = videoId ? await getVideoMeta(videoId) : null; // 說明裡的時間表要用來建議換人點
      if (reuse?.candidates?.length) return { found: { candidates: reuse.candidates, moderator: reuse.moderator ?? null, tier: null }, meta, warning: null };
      let found = { candidates: [], moderator: null, tier: null };
      let warning = null;
      if (!hasKey()) warning = '沒有設定 OPENROUTER_API_KEY，所以沒有自動找候選人；請自己加入候選人';
      else {
        try {
          found = await identifyCandidates({ meta: reuse?.confirmed ? null : meta, cues: b.cues, onProgress, signal });
        } catch (e) {
          if (signal.aborted || !(e instanceof SpeakerError)) throw e;
          warning = e.message; // 找不到人、模型輸出不能用、連不上 OpenRouter：都不擋住使用者
        }
      }
      return { found, meta, warning };
    };
    const build = (out, cues, saved) => {
      const marks = suggestMarks({ description: out.meta?.description, cues, candidates: out.found.candidates, moderator: out.found.moderator });
      return assignment({
        candidates: out.found.candidates,
        marks,
        cues,
        saved: {
          tier: out.found.tier,
          moderator: out.found.moderator,
          usedMeta: Boolean(out.meta),
          meta: out.meta ? { title: out.meta.title, description: String(out.meta.description || '').slice(0, 10000) } : null,
          ...saved,
        },
      });
    };
    if (b.runId === undefined) {
      const out = await find();
      return { ...build(out, b.cues), warning: out.warning };
    }
    const got = await runs.getRun(b.runId); // 沒有這筆分析就 404／400
    const cues = got.transcript?.cues ?? b.cues;
    const reuse = { candidates: got.run.candidates, moderator: got.run.moderator, confirmed: Boolean(got.run.source.confirmed) };
    let warning = null;
    const result = await runs.recordStage(
      b.runId,
      'speakers',
      async () => {
        const out = await find(reuse);
        warning = out.warning;
        const data = build(out, cues);
        return { result: data, data, extra: { candidates: data.candidates } };
      },
      { signal }
    );
    return { ...result, runId: b.runId, warning };
  })
);

const recovered = await runs.recoverInterrupted();
if (recovered) console.log(`上次中斷的步驟 ${recovered} 個，已標成失敗，可以重新開始`);

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`政見發表會逐句分析：http://localhost:${port}`);
  console.log(isMock() ? '目前為模擬模式（未設定 TYPESAFE_API_KEY）' : `使用 Jev 模型 ${MODEL}`);
});
