// Jev 分析是伺服器上的背景工作：由一次請求啟動，之後不依賴任何瀏覽器連線。
// 每一批分類完就把目前的標記存進 data/<uuid>/analysis.json（complete: false），
// 所以取消、失敗或伺服器被停掉，已經做完的批次都還在，可以接續或重跑。
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { applyCorrections, buildSentences, markTrimmed } from '../public/segment.js';
import { classify, link } from './jev.js';
import { CONTEXT_BEFORE, MAX_LINK_CANDIDATES } from './questions.js';
import * as runs from './runs.js';

const BATCH = Number(process.env.ANALYSIS_BATCH || 20);
const BATCH_DELAY_MS = Number(process.env.ANALYSIS_BATCH_DELAY_MS || 0); // 只給測試用：讓批次慢下來才能在中途取消
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const jobs = new Map(); // runId -> { abort }
export const isAnalyzing = (runId) => jobs.has(runId);

// 候選人標籤：「3號 柯文哲」；沒有號次就只有名字（和網頁一致）
export function candidateLabels(candidates) {
  return candidates.map((c, i) => {
    const name = String(c.name || '').trim();
    const num = c.number ?? null;
    return { id: c.id, number: num, name, label: num ? `${num}號${name ? ` ${name}` : ''}` : name || `候選人${i + 1}` };
  });
}

// 從這筆分析存好的逐字稿與講者結果，重建要分類的句子（和網頁看到的是同一份）
export function buildItems({ transcript, speakers }) {
  const cands = candidateLabels(speakers.candidates || []);
  const cues = markTrimmed(applyCorrections(transcript.cues, speakers.corrections || []), speakers.segments || []);
  const who = speakers.speakers.map((sp, i) => (cues[i]?.trimmed ? 'trimmed' : sp));
  const sents = buildSentences(cues, who);
  const ids = new Set(cands.map((c) => c.id));
  const name = (id) => ({ mod: '主持人', other: '其他', trimmed: '略過內容' })[id] ?? cands.find((c) => c.id === id)?.label ?? '未知';
  const items = sents
    .filter((s) => ids.has(s.speaker))
    .map((s) => ({
      id: s.id,
      speakerId: s.speaker,
      text: s.text,
      context: sents.slice(Math.max(0, s.idx - CONTEXT_BEFORE), s.idx).map((p) => `${name(p.speaker)}：${p.text}`),
    }));
  const fingerprint = createHash('sha1').update(JSON.stringify(items.map((i) => [i.id, i.speakerId, i.text]))).digest('hex');
  return { cands, sents, items, fingerprint, name };
}

const progressOf = (phase, done, total) => ({ phase, done, total });

async function runJob(runId, { signal, cands, sents, items, fingerprint, name, labels, tokens, mode }) {
  const candPayload = cands.map(({ id, number, name: n, label }) => ({ id, number, name: n, label }));
  const ids = new Set(cands.map((c) => c.id));
  const meta = { mode, model: undefined, tokens, at: undefined };
  const body = (links, complete) => (cur) => ({
    candidates: candPayload,
    labels: [...labels.entries()],
    links,
    overrides: cur?.overrides ?? [], // 使用者中途改的類別不會被蓋掉
    meta: { ...meta, at: new Date().toISOString() },
    complete,
    fingerprint,
  });
  const cancelled = () => Object.assign(new Error('已取消'), { cancelled: true });

  const todo = items.filter((it) => !labels.has(it.id));
  for (let i = 0; i < todo.length; i += BATCH) {
    if (signal.aborted) throw cancelled();
    if (BATCH_DELAY_MS) await sleep(BATCH_DELAY_MS);
    const r = await classify(todo.slice(i, i + BATCH), candPayload, { signal });
    for (const x of r.results) if (x) labels.set(x.id, x);
    meta.tokens += r.inputTokens || 0;
    meta.mode = r.mode;
    meta.model = r.model;
    await runs.updateStageFile(runId, 'analysis', body([], false));
    await runs.setProgress(runId, 'analysis', progressOf('classify', labels.size, items.length));
    if (signal.aborted) throw cancelled();
  }
  if (labels.size < items.length || items.some((it) => !labels.has(it.id))) throw new Error('分析結果不完整');

  // 第二階段：每句防禦，從先前針對他的攻擊裡挑出在回應哪一句
  const attacks = sents.filter((s) => labels.get(s.id)?.function === 'attack' && ids.has(labels.get(s.id).target));
  const defenses = sents
    .filter((s) => labels.get(s.id)?.function === 'defense')
    .map((s) => ({
      id: s.id,
      speakerId: s.speaker,
      text: s.text,
      options: attacks
        .filter((a) => a.idx < s.idx && labels.get(a.id).target === s.speaker)
        .slice(-MAX_LINK_CANDIDATES)
        .map((a) => ({ id: a.id, speakerLabel: name(a.speaker), text: a.text })),
    }))
    .filter((d) => d.options.length);
  const links = new Map();
  for (let i = 0; i < defenses.length; i += BATCH) {
    if (signal.aborted) throw cancelled();
    await runs.setProgress(runId, 'analysis', progressOf('link', i, defenses.length));
    const r = await link(defenses.slice(i, i + BATCH), candPayload, { signal });
    for (const x of r.results) if (x?.attackId) links.set(x.id, x.attackId);
    meta.tokens += r.inputTokens || 0;
    if (signal.aborted) throw cancelled();
  }
  await runs.completeStage(runId, 'analysis', body([...links.entries()], true));
}

// mode: 'restart' 從第 1 批重跑（丟掉舊結果）；'continue' 只分類還沒有標記的句子
export async function startAnalysis(runId, { mode = 'restart' } = {}) {
  if (!['restart', 'continue'].includes(mode)) throw new runs.RunError("mode 必須是 'restart' 或 'continue'", 400);
  if (jobs.has(runId)) throw new runs.RunError('這筆分析正在進行中', 409);
  const got = await runs.getRun(runId);
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers) throw new runs.RunError('請先完成抓字幕和切分講者', 409);

  const built = buildItems({ transcript: got.transcript, speakers: got.speakers });
  if (!built.items.length) throw new runs.RunError('沒有候選人的發言可以分析', 409);

  const labels = new Map();
  let tokens = 0;
  if (mode === 'continue') {
    const a = got.analysis;
    if (!a || a.complete !== false) throw new runs.RunError('沒有可以接續的分析，請重跑', 409);
    if (a.fingerprint !== built.fingerprint) throw new runs.RunError('逐字稿或講者切分和這份分析不一樣，無法接續，請重跑', 409);
    for (const [id, l] of a.labels) labels.set(id, l);
    tokens = a.meta?.tokens ?? 0;
  }

  await runs.setStage(runId, 'analysis', { status: 'running' }); // 已在進行中會丟 409，不會開第二份工作
  const ac = new AbortController();
  jobs.set(runId, { abort: ac });
  try {
    if (mode === 'restart') await runs.discardStageFile(runId, 'analysis');
    await runs.setProgress(runId, 'analysis', progressOf('classify', labels.size, built.items.length));
  } catch (e) {
    jobs.delete(runId);
    await runs.setStage(runId, 'analysis', { status: 'failed', error: e.message }).catch(() => {});
    throw e;
  }

  runJob(runId, { ...built, signal: ac.signal, labels, tokens, mode })
    .catch((e) => {
      const counts = `已標記 ${labels.size} / 預期 ${built.items.length} 句`;
      if (!e.cancelled) console.error(e);
      return runs.setStage(runId, 'analysis', { status: 'failed', error: e.cancelled ? `已取消（${counts}）` : `${e.message}（${counts}）` });
    })
    .catch((e) => console.error(e))
    .finally(() => jobs.delete(runId));
  return (await runs.getRun(runId)).run;
}

export function cancelAnalysis(runId) {
  const job = jobs.get(runId);
  if (!job) throw new runs.RunError('這筆分析沒有正在進行的工作', 404);
  job.abort.abort();
}
