import '../env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { hasSentencePunctuation } from '#lib/rule/segment.ts';
import { candidateLabels, speakerName } from '#lib/rule/candidates.ts';
import {
  analysedUnits,
  speakerCues,
  type AnalysisFile,
  type AnalysisMeta,
  type AnalysisSettings,
  type FailedTurn,
  type SavedRun,
  type SpeakersFile,
  type TranscriptFile,
  type UnitSplitInfo,
} from '#lib/rule/saved-run.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Run } from '#lib/definition/type/run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Label, Point, Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { exchangeView, type Section } from '#lib/rule/exchanges.ts';
import { canClassify, classify, jevModel, mockLabels, type ClassifyItem } from './jev.ts';
import { pool } from '../pool.ts';
import { settingNum } from '../settings.ts';
import { mockLinks } from './mock.ts';
import { issuePoints, plainPoints } from './discussion-points.ts';
import { buildClassifyQuestions, CONTEXT_AFTER, CONTEXT_BEFORE } from './questions.ts';
import { applyLabelRecheck, canRecheck, lowFields, recheckAll, recheckModel, type RecheckItem } from './recheck.ts';
import {
  canExchange,
  exchangeConcurrency,
  exchangeIndex,
  exchangeModel,
  exchangeTranscript,
  exchangeTurn,
  roleName,
  unitTranscript,
  type ExchangeTurn,
} from './exchange-pass.ts';
import * as runs from '../runs.ts';

export { candidateLabels, type AnalysisSettings, type FailedTurn };
import { JobStopped, startJob, type Job } from '../stage-jobs.ts';
import { unitPlan } from '#lib/rule/units.ts';

const BATCH_DELAY_MS = Number(process.env.ANALYSIS_BATCH_DELAY_MS || 0); // 只給測試用：讓批次慢下來才能在中途取消
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export interface BuildInput {
  transcript: Pick<TranscriptFile, 'cues'>;
  speakers: Pick<SpeakersFile, 'candidates' | 'speakers' | 'segments' | 'sections'>;
  groups?: number[];
  minChars?: number;
  contextBefore?: number;
  contextAfter?: number;
}
export interface Built {
  cands: (Candidate & { label: string })[];
  sents: Sentence[];
  items: ClassifyItem[];
  fingerprint: string;
  name: (id: string) => string;
  cues: Cue[];
  who: string[];
}

export function buildItems({
  transcript,
  speakers,
  groups,
  minChars,
  contextBefore = CONTEXT_BEFORE,
  contextAfter = CONTEXT_AFTER,
}: BuildInput): Built {
  const cands = candidateLabels(speakers.candidates || []);
  const { cues, who } = speakerCues(transcript, speakers);
  const sents = analysedUnits({ cues, who, groups, minChars });
  const ids = new Set(cands.map((c) => c.id));
  const name = speakerName(cands);
  const items = sents
    .filter((s) => ids.has(s.speaker))
    .map((s) => ({
      id: s.id,
      speakerId: s.speaker,
      text: s.text,
      context: sents.slice(Math.max(0, s.idx - contextBefore), s.idx).map((p) => `${name(p.speaker)}：${p.text}`),
      contextAfter: sents.slice(s.idx + 1, s.idx + 1 + contextAfter).map((p) => `${name(p.speaker)}：${p.text}`),
    }));
  const fingerprint = createHash('sha1')
    .update(JSON.stringify(items.map((i) => [i.id, i.speakerId, i.text])))
    .digest('hex');
  return { cands, sents, items, fingerprint, name, cues, who };
}

const progressOf = (phase: string, done: number, total: number) => ({ phase, done, total });

interface JobInput {
  job: Job<'analysis'>;
  cfg: AnalysisSettings;
  labels: Map<string, Label>;
  tokens: number;
  mode: string;
  groups: number[];
  split?: UnitSplitInfo;
  source: BuildInput;
  done?: { links?: [string, UnitLink][]; points?: Point[]; modelCost?: number; exchangeFailed?: FailedTurn[] };
  savedMeta?: { mode?: string; model?: string };
  mock?: boolean;
}

async function runJob({
  job,
  cfg,
  labels,
  tokens,
  mode,
  groups,
  split,
  source,
  done,
  savedMeta,
  mock,
}: JobInput): Promise<void> {
  const { signal } = job;
  const { cands, sents, items, fingerprint, cues } = buildItems({
    ...source,
    groups,
    minChars: cfg.minUnitChars,
    contextBefore: cfg.contextBefore,
    contextAfter: cfg.contextAfter,
  });
  const BATCH = cfg.batch;
  const jev = { signal, model: cfg.jevModel, concurrency: cfg.concurrency, mock };
  const candPayload = cands.map(({ id, number, name: n, label }) => ({ id, number, name: n, label }));
  const meta: AnalysisMeta = {
    mode: savedMeta?.mode ?? mode,
    model: savedMeta?.model,
    tokens,
    at: undefined,
    exchangeModel: cfg.exchangeModel,
    modelCost: done?.modelCost ?? 0,
    exchangeFailed: done?.exchangeFailed ?? [],
  };
  const links = new Map<string, UnitLink>(done?.links ?? []);
  // 討論點：有這個欄位（空的也算）就是做完了，接續時不再問
  let points: Point[] | null = done?.points ?? null;
  const body =
    (complete: boolean) =>
    (cur: AnalysisFile | null): AnalysisFile => ({
      labels: [...labels.entries()],
      overrides: cur?.overrides ?? [], // 使用者中途改的類別不會被蓋掉
      edits: cur?.edits ?? {},
      meta: { ...meta, at: new Date().toISOString() },
      complete,
      fingerprint,
      settings: cfg,
      groups,
      ...(split ? { split } : {}),
      links: [...links.entries()],
      ...(points ? { points } : {}),
    });
  // 這一步被重設了（前面的步驟重做）：不再寫任何東西，工作結束
  const save = async () => {
    if (!(await job.save(body(false)))) throw new JobStopped();
  };

  // 單位的分組先存起來：接續時用同一份
  if (!labels.size) await save();
  await job.progress(progressOf('classify', labels.size, items.length));
  const todo = items.filter((it) => !labels.has(it.id));
  // 這次一句都沒有分類、複查也沒有改任何答案（只重做回應，或接續時只剩回應的階段）：類別沒變，做完時政見摘要留著
  let labelsChanged = todo.length > 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    signal.throwIfAborted();
    if (BATCH_DELAY_MS) await sleep(BATCH_DELAY_MS);
    const r = await classify(todo.slice(i, i + BATCH), candPayload, jev);
    for (const x of r.results) if (x) labels.set(x.id, x);
    meta.tokens += r.inputTokens || 0;
    meta.mode = r.mode;
    meta.model = r.model;
    await save();
    await job.progress(progressOf('classify', labels.size, items.length));
    signal.throwIfAborted();
  }
  if (labels.size < items.length || items.some((it) => !labels.has(it.id))) throw new Error('分析結果不完整');

  const kept = sents.filter((s) => s.speaker !== 'trimmed');
  const role = roleName(cands);

  const low = cfg.lowConfidence;
  const recheckPass = async (
    phase: string,
    list: RecheckItem[],
    apply: (id: string, answers: Record<string, string>) => void,
  ) => {
    if (!cfg.recheckModel || !list.length) return;
    signal.throwIfAborted();
    await job.progress(progressOf(phase, 0, Math.ceil(list.length / BATCH)));
    await recheckAll(list, unitTranscript(sents, source.speakers.sections, role), {
      signal,
      model: cfg.recheckModel,
      batch: BATCH,
      concurrency: cfg.exchangeConcurrency,
      onBatch: async (b, doneBatches, total) => {
        meta.modelCost += b.cost;
        for (const [id, got] of b.answers) apply(id, got);
        await save();
        await job.progress(progressOf(phase, doneBatches, total));
      },
    });
  };
  const byId = new Map(sents.map((s) => [s.id, s]));
  const labelItems: RecheckItem[] = [];
  for (const [id, l] of labels) {
    const u = byId.get(id);
    const fields = lowFields(l, low);
    if (!u || !fields.length) continue;
    const all = buildClassifyQuestions(u.speaker, cands);
    labelItems.push({
      id,
      state: {
        candidates: cands.map((c) => c.label),
        speaker: cands.find((c) => c.id === u.speaker)?.label ?? u.speaker,
        sentence: u.text,
      },
      questions: Object.fromEntries(fields.map((f) => [f.qid, all[f.qid]])),
    });
  }
  await recheckPass('recheck-labels', labelItems, (id, got) => {
    labels.set(id, applyLabelRecheck(labels.get(id)!, got));
    labelsChanged = true;
  });

  const index = exchangeIndex(sents, cues.length, (c) => cues[c].text);
  const todoTurns = index.turns.filter((t) => t.units.some((u) => !links.has(u.id)));
  if (!cfg.exchangeModel) {
    for (const [id, r] of mockLinks(sents, (x) => labels.get(x))) if (!links.has(id)) links.set(id, r);
    await save();
  } else if (todoTurns.length) {
    const transcript = exchangeTranscript(index, (c) => cues[c].text, role);
    let doneTurns = 0;
    await job.progress(progressOf('exchange', 0, todoTurns.length));
    // 工作池等每一輪都停了才丟出錯誤，所以不會在失敗之後才寫
    await pool(todoTurns, { concurrency: cfg.exchangeConcurrency, warmFirst: true, signal }, async (t, turnSignal) => {
      const r = await exchangeTurn(t, transcript, index, role(t.speaker), {
        signal: turnSignal,
        model: cfg.exchangeModel!,
      });
      meta.modelCost += r.cost;
      if (r.bad.length)
        meta.exchangeFailed.push({ turn: index.turns.indexOf(t) + 1, speaker: t.speaker, units: r.bad });
      // 別的輪失敗時已經回來的結果也存（花了錢）
      for (const [id, x] of r.links) links.set(id, x);
      await save();
      await job.progress(progressOf('exchange', ++doneTurns, todoTurns.length));
    });
  }
  const view = exchangeView(sents, links);

  if (!points) {
    signal.throwIfAborted();
    await job.progress(progressOf('points', 0, 1));
    if (!cfg.exchangeModel) points = plainPoints(view.tracks(), kept);
    else {
      const r = await issuePoints(view.tracks(), kept, role, view.pointsAt, { signal, model: cfg.exchangeModel }).catch(
        (e) => {
          signal.throwIfAborted();
          throw e;
        },
      );
      meta.modelCost += r.cost;
      points = r.points;
    }
    await save();
    signal.throwIfAborted();
  }

  await job.finish(body(true), { keepLater: !labelsChanged });
}

export const ANALYSIS_MODES = ['restart', 'continue', 'exchanges'] as const;
export type AnalysisMode = (typeof ANALYSIS_MODES)[number];
const isMode = (m: string): m is AnalysisMode => (ANALYSIS_MODES as readonly string[]).includes(m);

export type AnalysisPlan = Omit<JobInput, 'job'> & { expected: number };

export class UnitsNotDone extends runs.RunError {
  readonly markPending: boolean;
  constructor(markPending: boolean) {
    super('請先完成「切分單位」這一步', 409);
    this.markPending = markPending;
  }
}

export const currentSettings = (): AnalysisSettings => ({
  jevModel: jevModel(),
  concurrency: settingNum('JEV_CONCURRENCY'),
  batch: settingNum('ANALYSIS_BATCH'),
  contextBefore: settingNum('CONTEXT_BEFORE'),
  contextAfter: settingNum('CONTEXT_AFTER'),
  minUnitChars: settingNum('MIN_UNIT_CHARS'),
  exchangeModel: canExchange() ? exchangeModel() : null,
  exchangeConcurrency: exchangeConcurrency(),
  lowConfidence: settingNum('LOW_CONFIDENCE') / 100,
  recheckModel: canRecheck() ? recheckModel() : null,
});

export function planAnalysis(got: SavedRun, mode: AnalysisMode, current: AnalysisSettings): AnalysisPlan {
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers)
    throw new runs.RunError('請先完成抓字幕和切分講者', 409);

  // 接續和只重做回應：用這份分析存好的分組，單位和指紋才對得上
  const a = got.analysis;
  if (mode === 'exchanges' && !a?.groups) throw new runs.RunError('沒有可以只重做交鋒的分析，請按「開始分析」', 409);
  const keep = mode === 'continue' || mode === 'exchanges';
  let groups: number[] | undefined = keep ? a?.groups : undefined;
  let split = keep ? a?.split : undefined;
  if (mode === 'restart' && !hasSentencePunctuation(got.transcript.cues.map((c: Cue) => c.text).join(''))) {
    throw new runs.RunError('這份逐字稿沒有標點，無法切成句子；請用「來源」重新取得這部影片的逐字稿', 409);
  }
  const source: BuildInput = { transcript: got.transcript, speakers: got.speakers };
  const plan = unitPlan(speakerCues(source.transcript, source.speakers), got.units, current.minUnitChars);
  // 接續時用原本那份（單位和前後文才一樣），重跑時用現在的
  // 只重做回應：單位和分類的前後文照這份分析的（單位才一樣），模型和流程參數用現在的（換模型、改設定就是要重做的原因）
  const now: AnalysisSettings = { ...current, minUnitChars: plan.minChars };
  const cfg: AnalysisSettings =
    mode === 'continue' && a?.settings
      ? a.settings
      : mode === 'exchanges' && a?.settings
        ? {
            ...now,
            minUnitChars: a.settings.minUnitChars,
            contextBefore: a.settings.contextBefore,
            contextAfter: a.settings.contextAfter,
          }
        : now;
  if (mode === 'restart') {
    const fromStep = st.units?.status === 'done' ? plan.groups : null;
    if (!fromStep) throw new UnitsNotDone(st.units?.status === 'done');
    groups = fromStep;
    split = { turns: plan.asked, fallback: plan.fallback, model: got.units?.model ?? null };
  }
  const built = buildItems({
    ...source,
    groups,
    minChars: cfg.minUnitChars,
    contextBefore: cfg.contextBefore,
    contextAfter: cfg.contextAfter,
  });
  if (!built.items.length) throw new runs.RunError('沒有候選人的發言可以分析', 409);

  const labels = new Map<string, Label>();
  let tokens = 0;
  if (mode === 'continue') {
    if (!a?.groups || a.complete !== false) throw new runs.RunError('沒有可以接續的分析，請重跑', 409);
    if (a.fingerprint !== built.fingerprint)
      throw new runs.RunError('逐字稿或講者切分和這份分析不一樣，無法接續，請重跑', 409);
    for (const [id, l] of a.labels) labels.set(id, l);
    tokens = a.meta?.tokens ?? 0;
  }
  if (mode === 'exchanges' && a) {
    if (a.fingerprint !== built.fingerprint)
      throw new runs.RunError('逐字稿或講者切分和這份分析不一樣，無法只重做回應，請重新分析', 409);
    for (const [id, l] of a.labels) labels.set(id, l);
    const missing = built.items.filter((it) => !labels.has(it.id)).length;
    if (missing) throw new runs.RunError(`還有 ${missing} 句沒有分類，請先按「開始分析」接著分類`, 409);
    tokens = a.meta?.tokens ?? 0;
  }

  const done =
    mode === 'continue' && a
      ? { links: a.links, points: a.points, modelCost: a.meta?.modelCost, exchangeFailed: a.meta?.exchangeFailed }
      : undefined;
  const savedMeta = keep && a?.meta ? { mode: a.meta.mode, model: a.meta.model } : undefined;
  return { cfg, labels, tokens, mode, groups: groups!, split, source, done, savedMeta, expected: built.items.length };
}

export async function startAnalysis(runId: string, { mode = 'restart' }: { mode?: string } = {}): Promise<Run> {
  if (!isMode(mode)) throw new runs.RunError("mode 必須是 'restart'、'continue' 或 'exchanges'", 400);
  const got = await runs.getRun(runId);
  let plan: AnalysisPlan;
  try {
    plan = planAnalysis(got, mode, currentSettings());
  } catch (e) {
    if (e instanceof UnitsNotDone && e.markPending) await runs.setStage(runId, 'units', { status: 'pending' });
    throw e;
  }
  const sample = got.run.source.kind === 'sample';
  if (plan.labels.size < plan.expected && !canClassify(sample))
    throw new runs.RunError('沒有設定 TYPESAFE_API_KEY：請在設定頁或 .env 設定後再按一次', 409);
  plan.mock = mockLabels(sample);
  const before = plan.savedMeta?.mode;
  if (mode === 'continue' && plan.labels.size && plan.labels.size < plan.expected && (before === 'mock') !== plan.mock)
    throw new runs.RunError('已經分好的類別和現在會用的分類方式不一樣（模擬的和 Jev 不能混在一起），請重新分析', 409);
  return startJob(runId, 'analysis', {
    prepare: async (job) => {
      if (mode === 'restart') {
        await job.discard();
        // 重跑會重新分類，舊的政見摘要不再對：一開始就作廢（不等分析做完），和網頁一致
        await job.reset('summary');
      }
      // 只重做回應：舊的回應結果先拿掉（分類、使用者的修正留著），取消之後就是一份可以接續的部分結果
      if (mode === 'exchanges')
        await job.save((cur) =>
          cur
            ? {
                ...cur,
                complete: false,
                links: [],
                points: undefined,
                meta: { ...cur.meta, modelCost: 0, exchangeFailed: [] },
              }
            : undefined,
        );
      await job.progress(progressOf('classify', plan.labels.size, plan.expected));
    },
    work: (job) => runJob({ job, ...plan }),
    failText: (m) => `${m}（已標記 ${plan.labels.size} / 預期 ${plan.expected} 句）`,
  });
}
