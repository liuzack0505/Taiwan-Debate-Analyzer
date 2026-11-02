// Jev 分析是伺服器上的背景工作：由一次請求啟動，之後不依賴任何瀏覽器連線。
// 每一批分類完就把目前的標記存進 data/<uuid>/analysis.json（complete: false），
// 所以取消、失敗或伺服器被停掉，已經做完的批次都還在，可以接續或重跑。
import './env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { applyCorrections, buildSentences, CURRENT_UNITS, hasSentencePunctuation, markTrimmed } from '../shared/segment.ts';
import type { Candidate, Cue, Label, Run, Sentence } from '../shared/types.ts';
import { classify, link, type ClassifyItem } from './jev.ts';
import type { DefenseItem } from './mock.ts';
import { CONTEXT_AFTER, CONTEXT_BEFORE, MAX_LINK_CANDIDATES } from './questions.ts';
import * as runs from './runs.ts';
import { state } from './state.ts';

const BATCH = Number(process.env.ANALYSIS_BATCH || 20);
const BATCH_DELAY_MS = Number(process.env.ANALYSIS_BATCH_DELAY_MS || 0); // 只給測試用：讓批次慢下來才能在中途取消
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const jobs = state.analysisJobs; // runId -> { abort }
export const isAnalyzing = (runId: string) => jobs.has(runId);

// 候選人標籤：「3號 柯文哲」；沒有號次就只有名字（和網頁一致）
export function candidateLabels(candidates: Pick<Candidate, 'id' | 'name' | 'number'>[]): (Candidate & { label: string })[] {
  return candidates.map((c, i) => {
    const name = String(c.name || '').trim();
    const num = c.number ?? null;
    return { id: c.id, number: num, name, label: num ? `${num}號${name ? ` ${name}` : ''}` : name || `候選人${i + 1}` };
  });
}

// 從這筆分析存好的逐字稿與講者結果，重建要分類的句子（和網頁看到的是同一份）
// units：句子單位的版本（沒有就是第 1 版；現在的是第 3 版，在強標點切）；ends：第 2 版（舊分析）要用的每個 cue 的句尾機率
/** speakers.json 裡分析會用到的部分 */
export interface SpeakersFile {
  candidates?: Candidate[];
  corrections?: { from: string; to: string }[];
  segments?: { from: number; to: number; trimmed: boolean; reason: string | null }[];
  speakers: string[];
}
export interface BuildInput {
  transcript: { cues: Cue[] };
  speakers: SpeakersFile;
  units?: number;
  ends?: number[];
  marks?: string[];
}
export interface Built {
  cands: (Candidate & { label: string })[];
  sents: Sentence[];
  items: ClassifyItem[];
  fingerprint: string;
  name: (id: string) => string;
  cues: Cue[];
}

export function buildItems({ transcript, speakers, units = 1, ends, marks }: BuildInput): Built {
  const cands = candidateLabels(speakers.candidates || []);
  const cues = markTrimmed(applyCorrections(transcript.cues, speakers.corrections || []), speakers.segments || []);
  const who = speakers.speakers.map((sp, i) => (cues[i]?.trimmed ? 'trimmed' : sp));
  const sents = buildSentences(cues, who, { version: units, ends, marks });
  const ids = new Set(cands.map((c) => c.id));
  const name = (id: string): string => ({ mod: '主持人', other: '其他', trimmed: '略過內容' } as Record<string, string>)[id] ?? cands.find((c) => c.id === id)?.label ?? '未知';
  const items = sents
    .filter((s) => ids.has(s.speaker))
    .map((s) => ({
      id: s.id,
      speakerId: s.speaker,
      text: s.text,
      context: sents.slice(Math.max(0, s.idx - CONTEXT_BEFORE), s.idx).map((p) => `${name(p.speaker)}：${p.text}`),
      contextAfter: sents.slice(s.idx + 1, s.idx + 1 + CONTEXT_AFTER).map((p) => `${name(p.speaker)}：${p.text}`),
    }));
  const fingerprint = createHash('sha1').update(JSON.stringify(items.map((i) => [i.id, i.speakerId, i.text]))).digest('hex');
  return { cands, sents, items, fingerprint, name, cues };
}

const progressOf = (phase: string, done: number, total: number) => ({ phase, done, total });

interface JobInput extends Built {
  signal: AbortSignal;
  labels: Map<string, Label>;
  tokens: number;
  mode: string;
  units: number;
  ends?: number[];
  marks?: string[];
}

async function runJob(runId: string, { signal, cands, sents, items, fingerprint, name, labels, tokens, mode, units, ends, marks }: JobInput): Promise<void> {
  const candPayload = cands.map(({ id, number, name: n, label }) => ({ id, number, name: n, label }));
  const ids = new Set(cands.map((c) => c.id));
  const meta: { mode: string; model: string | undefined; tokens: number; at: string | undefined } = { mode, model: undefined, tokens, at: undefined };
  const body = (links: [string, string][], complete: boolean) => (cur: { overrides?: unknown[]; edits?: unknown } | null) => ({
    candidates: candPayload,
    labels: [...labels.entries()],
    links,
    overrides: cur?.overrides ?? [], // 使用者中途改的類別不會被蓋掉
    edits: cur?.edits ?? {}, // 改的細節也一樣
    meta: { ...meta, at: new Date().toISOString() },
    complete,
    fingerprint,
    units,
    ...(ends ? { ends } : {}),
    ...(marks ? { marks } : {}),
  });
  const cancelled = () => Object.assign(new Error('已取消'), { cancelled: true });

  if (ends && !labels.size) await runs.updateStageFile(runId, 'analysis', body([], false)); // 句尾機率先存起來：接續時不用再問 Jev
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
  const attacks = sents.filter((s) => labels.get(s.id)?.function === 'attack' && ids.has(labels.get(s.id)!.target));
  const defenses: DefenseItem[] = sents
    .filter((s) => labels.get(s.id)?.function === 'defense')
    .map((s) => ({
      id: s.id,
      speakerId: s.speaker,
      text: s.text,
      options: attacks
        .filter((a) => a.idx < s.idx && labels.get(a.id)!.target === s.speaker)
        .slice(-MAX_LINK_CANDIDATES)
        .map((a) => ({ id: a.id, speakerLabel: name(a.speaker), text: a.text })),
    }))
    .filter((d) => d.options.length);
  const links = new Map<string, string>();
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
export async function startAnalysis(runId: string, { mode = 'restart' }: { mode?: string } = {}): Promise<Run> {
  if (!['restart', 'continue'].includes(mode)) throw new runs.RunError("mode 必須是 'restart' 或 'continue'", 400);
  if (jobs.has(runId)) throw new runs.RunError('這筆分析正在進行中', 409);
  const got = await runs.getRun(runId);
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers) throw new runs.RunError('請先完成抓字幕和切分講者', 409);

  // 新的分析用最新版的句子單位（在強標點切，不需要問 Jev 句尾）；接續用存下來的版本（舊版有存句尾機率）
  const a = got.analysis;
  const units = mode === 'continue' ? a?.units ?? 1 : CURRENT_UNITS;
  const ends = mode === 'continue' ? a?.ends : undefined;
  const marks = mode === 'continue' ? a?.marks : undefined;
  if (mode !== 'continue' && !hasSentencePunctuation(got.transcript.cues.map((c: Cue) => c.text).join(''))) {
    // 這份逐字稿是舊版做的（沒有標點）：新版的句子單位在標點切，切不出句子
    throw new runs.RunError('這份逐字稿沒有標點，無法切成句子；請用「來源」重新取得這部影片的逐字稿', 409);
  }
  if (units === 2 && !ends) throw new runs.RunError('這份分析缺少句尾資料，請重跑', 409);
  const built = buildItems({ transcript: got.transcript, speakers: got.speakers, units, ends, marks });
  if (!built.items.length) throw new runs.RunError('沒有候選人的發言可以分析', 409);

  const labels = new Map<string, Label>();
  let tokens = 0;
  if (mode === 'continue') {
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
    await runs.setStage(runId, 'analysis', { status: 'failed', error: (e as Error).message }).catch(() => {});
    throw e;
  }

  const job = () => runJob(runId, { ...built, signal: ac.signal, labels, tokens, mode, units, ends, marks });
  job()
    .catch((e: Error & { cancelled?: boolean }) => {
      const counts = `已標記 ${labels.size} / 預期 ${built.items.length} 句`;
      if (!e.cancelled) console.error(e);
      return runs.setStage(runId, 'analysis', { status: 'failed', error: e.cancelled ? `已取消（${counts}）` : `${e.message}（${counts}）` });
    })
    .catch((e) => console.error(e))
    .finally(() => jobs.delete(runId));
  return (await runs.getRun(runId)).run;
}

export function cancelAnalysis(runId: string): void {
  const job = jobs.get(runId);
  if (!job) throw new runs.RunError('這筆分析沒有正在進行的工作', 404);
  job.abort.abort();
}
