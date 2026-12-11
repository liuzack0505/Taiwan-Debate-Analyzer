// Jev 分析是伺服器上的背景工作：由一次請求啟動，之後不依賴任何瀏覽器連線。
// 每一批分類完就把目前的標記存進 data/<uuid>/analysis.json（complete: false），
// 所以取消、失敗或伺服器被停掉，已經做完的批次都還在，可以接續或重跑。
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
import { classify, jevModel, type ClassifyItem } from './jev.ts';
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

// 從這筆分析存好的逐字稿與講者結果，建出要分類的單位（第 4 版，一件事一個單位；和網頁看到的是同一份）、前後文和指紋。
// groups：每個單位開頭的 cue 編號（沒有就是一句一個單位）。單位本身在 rule/saved-run.ts 算（analysedUnits）
export interface BuildInput {
  transcript: Pick<TranscriptFile, 'cues'>;
  speakers: Pick<SpeakersFile, 'candidates' | 'speakers' | 'segments' | 'sections'>;
  groups?: number[];
  /** 這份分析用的設定（短句字數、前後文句數）；沒給就用預設值 */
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
  /** 接續時已經做好的回應階段（連線、討論點），和語言模型的花費 */
  done?: { links?: [string, UnitLink][]; points?: Point[]; modelCost?: number; exchangeFailed?: FailedTurn[] };
  /** 接續或只重做回應時：存著的分類是哪個服務、哪個模型做的（這次沒有再分類就照舊） */
  savedMeta?: { mode?: string; model?: string };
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
}: JobInput): Promise<void> {
  const { signal } = job;
  // 單位在「切分單位」那一步就切好了（startAnalysis 從 units.json 拿分組）；分析只依單位分類
  const { cands, sents, items, fingerprint, cues } = buildItems({
    ...source,
    groups,
    minChars: cfg.minUnitChars,
    contextBefore: cfg.contextBefore,
    contextAfter: cfg.contextAfter,
  });
  const BATCH = cfg.batch;
  const jev = { signal, model: cfg.jevModel, concurrency: cfg.concurrency };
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
  // 回應的階段：每個單位的連線和討論點。只存連線；討論線的單位從連線算（rule/exchanges.ts）
  const links = new Map<string, UnitLink>(done?.links ?? []);
  // 討論點：有這個欄位（空的也算）就是做完了，接續時不再問
  let points: Point[] | null = done?.points ?? null;
  const body =
    (complete: boolean) =>
    (cur: AnalysisFile | null): AnalysisFile => ({
      labels: [...labels.entries()],
      overrides: cur?.overrides ?? [], // 使用者中途改的類別不會被蓋掉
      edits: cur?.edits ?? {}, // 改的細節也一樣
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

  // 複查：Jev 信心低於門檻的答案，由複查模型讀整場逐字稿重選（沒有複查模型就跳過）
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

  // 交鋒：每一輪發言（每一位說話者），模型讀整場逐字稿說每個單位回應誰；做完一輪存一次。
  // 第一輪先單獨送（寫進快取），其他的同時送；模擬模式或沒有金鑰：只看輪次的順序和分類
  const index = exchangeIndex(sents, cues.length, (c) => cues[c].text);
  const todoTurns = index.turns.filter((t) => t.units.some((u) => !links.has(u.id)));
  if (!cfg.exchangeModel) {
    for (const [id, r] of mockLinks(sents, (x) => labels.get(x))) if (!links.has(id)) links.set(id, r);
    await save();
  } else if (todoTurns.length) {
    const transcript = exchangeTranscript(index, (c) => cues[c].text, role);
    let doneTurns = 0;
    await job.progress(progressOf('exchange', 0, todoTurns.length));
    // 第一輪先單獨送（寫進快取）。一輪失敗（OpenRouter 自己重試之後還是不行）就停掉其他輪，分析失敗；
    // 做完的輪次已經存了，接續時只做剩下的。工作池等每一輪都停了才丟出錯誤，所以不會在失敗之後才寫
    await pool(todoTurns, { concurrency: cfg.exchangeConcurrency, warmFirst: true, signal }, async (t, turnSignal) => {
      const r = await exchangeTurn(t, transcript, index, role(t.speaker), {
        signal: turnSignal,
        model: cfg.exchangeModel!,
      });
      meta.modelCost += r.cost;
      // 重問之後還是沒通過檢查的單位：連線不完整，記下是哪一輪，頁面會告訴使用者
      if (r.bad.length)
        meta.exchangeFailed.push({ turn: index.turns.indexOf(t) + 1, speaker: t.speaker, units: r.bad });
      // 別的輪失敗時已經回來的結果也存（花了錢）
      for (const [id, x] of r.links) links.set(id, x);
      await save();
      await job.progress(progressOf('exchange', ++doneTurns, todoTurns.length));
    });
  }
  const view = exchangeView(sents, links);

  // 討論點：一個請求，模型把連線接成的線裡的單位依議題分成討論點（issuePoints）。模擬模式或沒有金鑰：每條線一個討論點，標題是開頭的字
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

// mode: 'restart' 從第 1 批重跑（丟掉舊結果）；'continue' 只做還沒做的（分類、回應的階段）；
// 'exchanges' 只重做交鋒的階段（交鋒、討論點）：單位、分類和使用者的修正都留著，不再問分類
export const ANALYSIS_MODES = ['restart', 'continue', 'exchanges'] as const;
export type AnalysisMode = (typeof ANALYSIS_MODES)[number];
const isMode = (m: string): m is AnalysisMode => (ANALYSIS_MODES as readonly string[]).includes(m);

/** 這次分析要怎麼做：工作需要的一切（除了 job），和預期要分類幾個單位 */
export type AnalysisPlan = Omit<JobInput, 'job'> & { expected: number };

/** 重跑時「切分單位」還沒做完（有輪次沒有單位）。markPending：那一步標成做完，要改回還沒做，網頁才會帶使用者去那一步 */
export class UnitsNotDone extends runs.RunError {
  readonly markPending: boolean;
  constructor(markPending: boolean) {
    super('請先完成「切分單位」這一步', 409);
    this.markPending = markPending;
  }
}

/** 設定頁現在的分析設定（minUnitChars 是設定頁的值；切好的單位有自己的字數時用單位的） */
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

/**
 * 開始分析之前的所有決定：存好的檔案、模式和現在的設定 → 這次的計畫，或拒絕（RunError，409）。
 * 純函式：不讀檔、不寫檔、不讀設定，所以每一種「模式 × 存好的狀態」都能直接測。
 */
export function planAnalysis(got: SavedRun, mode: AnalysisMode, current: AnalysisSettings): AnalysisPlan {
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers)
    throw new runs.RunError('請先完成抓字幕和切分講者', 409);

  // 重跑：分組來自「切分單位」這一步；接續和只重做回應：用這份分析存好的分組，單位和指紋才對得上
  const a = got.analysis;
  // 只重做回應：要有一份分析（單位的分組存在裡面）
  if (mode === 'exchanges' && !a?.groups) throw new runs.RunError('沒有可以只重做交鋒的分析，請按「開始分析」', 409);
  const keep = mode === 'continue' || mode === 'exchanges'; // 用這份分析存好的單位
  let groups: number[] | undefined = keep ? a?.groups : undefined;
  let split = keep ? a?.split : undefined;
  if (mode === 'restart' && !hasSentencePunctuation(got.transcript.cues.map((c: Cue) => c.text).join(''))) {
    // 單位從強標點切出的句子開始，沒有標點就切不出句子
    throw new runs.RunError('這份逐字稿沒有標點，無法切成句子；請用「來源」重新取得這部影片的逐字稿', 409);
  }
  const source: BuildInput = { transcript: got.transcript, speakers: got.speakers };
  // 切分單位這一步現在的單位（重跑用它的分組；字數跟著切分單位那一步）
  const plan = unitPlan(speakerCues(source.transcript, source.speakers), got.units, current.minUnitChars);
  // 這次分析的設定：接續時用原本那份（單位和前後文才一樣），重跑時用現在的；短句字數跟著切分單位那一步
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
  // 重跑：分組來自「切分單位」這一步（每一輪都要有單位）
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

  // 接續：存好的回應結果留著，只做還沒做的（段落的種類不影響回應的結果）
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
