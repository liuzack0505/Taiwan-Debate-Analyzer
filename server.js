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
const { fetchTranscript, parseVideoId } = await import('./lib/youtube.js');
const runs = await import('./lib/runs.js');
const { classify, link, isMock, MODEL } = await import('./lib/jev.js');
const { identify, identifyCandidates, hasKey, modelName, SpeakerError } = await import('./lib/speakers.js');
const { getVideoMeta } = await import('./lib/videometa.js');
const { LOW_CONFIDENCE, CONTEXT_BEFORE, MAX_LINK_CANDIDATES, FUNCTION_LABELS, TOPIC_LABELS, DEFENSE_LABELS } =
  await import('./lib/questions.js');

const app = express();
app.use(express.json({ limit: '8mb' }));
app.use(express.static(path.join(here, 'public')));

const wrap = (fn) => async (req, res) => {
  try {
    res.json(await fn(req.body));
  } catch (e) {
    console.error(e);
    res.status(e.status && e.status < 600 ? e.status : 500).json({ error: e.message });
  }
};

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

const runRoute = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (e) {
    if (!(e instanceof runs.RunError)) console.error(e);
    res.status(e.status && e.status < 600 ? e.status : 500).json({ error: e.message });
  }
};
const badBody = (m) => new runs.RunError(m, 400);
const isPair = (x, ...types) => Array.isArray(x) && x.length === 2 && x.every((v, k) => typeof v === types[k] || (types[k] === 'object' && v && typeof v === 'object'));

app.post('/api/runs', runRoute(async (req) => ({ run: await runs.createRun({ source: req.body?.source, candidates: req.body?.candidates }) })));
app.get('/api/runs', runRoute(async () => ({ runs: await runs.listRuns() })));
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

// 範例資料自帶候選人和講者（不呼叫模型），所以由瀏覽器直接交給伺服器存；只有來源是 sample 的分析可以這樣做
app.put(
  '/api/runs/:id/speakers',
  runRoute(async (req) => {
    const got = await runs.getRun(req.params.id);
    if (got.run.source.kind !== 'sample') throw new runs.RunError('只有範例資料可以直接寫入講者結果', 403);
    const b = req.body || {};
    const n = got.transcript?.cues?.length;
    if (!n) throw badBody('請先存好逐字稿');
    if (!Array.isArray(b.speakers) || b.speakers.length !== n || !b.speakers.every((x) => typeof x === 'string')) throw badBody('speakers 的筆數要和逐字稿一樣');
    if (!Array.isArray(b.candidates) || b.candidates.length > 12 || !b.candidates.every((c) => typeof c?.id === 'string' && typeof c?.name === 'string')) throw badBody('candidates 格式不對');
    const candidates = b.candidates.map((c) => ({ id: c.id, number: c.number ?? null, name: c.name.slice(0, 40) }));
    const data = { model: 'sample', tier: null, candidates, moderator: null, segments: [], speakers: b.speakers, corrections: [], trimmedSeconds: 0, usedMeta: false, meta: null };
    return { run: await runs.completeStage(req.params.id, 'speakers', data, { candidates }) };
  })
);

// 分析（Jev 分類）由瀏覽器跑：開始與失敗時回報狀態，完成時把結果交給伺服器存
app.patch(
  '/api/runs/:id/stages/analysis',
  runRoute(async (req) => {
    const status = req.body?.status;
    if (!['running', 'failed'].includes(status)) throw badBody("status 必須是 'running' 或 'failed'");
    return { run: await runs.setStage(req.params.id, 'analysis', { status, error: req.body?.error }) };
  })
);
app.put(
  '/api/runs/:id/analysis',
  runRoute(async (req) => {
    const b = req.body || {};
    const okList = (v, ...types) => Array.isArray(v) && v.length <= 50000 && v.every((x) => isPair(x, ...types));
    if (!okList(b.labels, 'string', 'object') || !okList(b.links ?? [], 'string', 'string') || !okList(b.overrides ?? [], 'string', 'string')) throw badBody('labels / links / overrides 格式不對');
    const data = { candidates: Array.isArray(b.candidates) ? b.candidates : [], labels: b.labels, links: b.links ?? [], overrides: b.overrides ?? [], meta: b.meta && typeof b.meta === 'object' ? b.meta : null };
    return { run: await runs.completeStage(req.params.id, 'analysis', data) };
  })
);

// 沒有字幕要用 Whisper 時，先從標題和說明找出候選人與主持人的名字，當成 Whisper 的提示（找不到就不給，不影響轉錄）
async function discoverNames(videoId, signal) {
  if (!hasKey()) return [];
  const meta = await getVideoMeta(videoId);
  if (!meta) return [];
  const r = await identifyCandidates({ meta, cues: [], signal });
  return [...r.candidates.map((c) => c.name), r.moderator].filter(Boolean);
}
// 沒帶 runId 就建立新的分析，並在第一個進度事件把編號送給網頁（這樣就算後面失敗，網頁也知道是哪一筆）
app.post(
  '/api/transcript',
  streamed(async (b, o) => {
    if (!parseVideoId(b.url)) return fetchTranscript(b.url, o); // 看不出是影片網址：照原本回 400，不建立紀錄
    let runId = b.runId;
    if (runId !== undefined) await runs.getRun(runId);
    else runId = (await runs.createRun({ source: { kind: 'youtube', url: String(b.url) } })).id;
    return runs.recordStage(
      runId,
      'transcript',
      async () => {
        o.onProgress({ stage: 'run', runId }); // 這一步已經標成 running 了，網頁此時重抓清單就會看到進行中
        const r = await fetchTranscript(b.url, { ...o, getNames: discoverNames });
        const data = { videoId: r.videoId, title: r.title, lang: r.lang, auto: r.auto, via: r.via, cues: r.cues };
        return { result: { ...r, runId }, data, extra: { source: { videoId: r.videoId, title: r.title } } };
      },
      { signal: o.signal }
    );
  })
);

const MAX_SPEAKER_CUES = 6000;
app.post(
  '/api/speakers',
  streamed(async (b, { signal, onProgress }) => {
    const bad = (m) => Object.assign(new Error(m), { status: 400 });
    if (!Array.isArray(b.cues) || !b.cues.length || b.cues.length > MAX_SPEAKER_CUES) throw bad(`cues 需為 1–${MAX_SPEAKER_CUES} 筆`);
    if (!b.cues.every((c) => typeof c?.text === 'string' && Number.isFinite(c.start))) throw bad('cues 格式不對');
    const split = async () => {
      if (!hasKey()) throw new SpeakerError('缺少 OPENROUTER_API_KEY：請在 .env 設定後重啟伺服器，才能自動切分講者', 503);
      // 候選人由系統自己找（先看標題和說明，找不到再看逐字稿開頭），請求裡的 candidates 一律忽略
      const videoId = typeof b.videoId === 'string' && /^[\w-]{11}$/.test(b.videoId) ? b.videoId : null;
      const meta = videoId ? await getVideoMeta(videoId) : null;
      const found = await identifyCandidates({ meta, cues: b.cues, onProgress, signal });
      const r = await identify({ cues: b.cues, candidates: found.candidates, moderator: found.moderator, meta, onProgress, signal });
      return { r, found, meta, videoId };
    };
    const reply = ({ r, found, meta }) => ({ ...r, candidates: found.candidates, moderator: found.moderator, tier: found.tier, model: modelName(), usedMeta: Boolean(meta) });
    if (b.runId === undefined) return reply(await split());
    await runs.getRun(b.runId); // 沒有這筆分析就 404／400，不去呼叫模型
    return runs.recordStage(
      b.runId,
      'speakers',
      async () => {
        const out = await split();
        const result = reply(out);
        const { model, candidates, moderator, tier, segments, speakers, corrections, trimmedSeconds, usedMeta } = result;
        const meta = out.meta ? { title: out.meta.title, description: String(out.meta.description || '').slice(0, 3000) } : null;
        return { result: { ...result, runId: b.runId }, data: { model, tier, candidates, moderator, segments, speakers, corrections, trimmedSeconds, usedMeta, meta }, extra: { candidates } };
      },
      { signal }
    );
  })
);

app.post(
  '/api/classify',
  wrap((b) => {
    if (!Array.isArray(b.items) || b.items.length > 200) throw Object.assign(new Error('items 需為 1–200 筆'), { status: 400 });
    return classify(b.items, b.candidates);
  })
);

app.post(
  '/api/link',
  wrap((b) => {
    if (!Array.isArray(b.defenses) || b.defenses.length > 200) throw Object.assign(new Error('defenses 需為 1–200 筆'), { status: 400 });
    return link(b.defenses, b.candidates);
  })
);

const recovered = await runs.recoverInterrupted();
if (recovered) console.log(`上次中斷的步驟 ${recovered} 個，已標成失敗，可以重新開始`);

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`政見發表會逐句分析：http://localhost:${port}`);
  console.log(isMock() ? '目前為模擬模式（未設定 TYPESAFE_API_KEY）' : `使用 Jev 模型 ${MODEL}`);
});
