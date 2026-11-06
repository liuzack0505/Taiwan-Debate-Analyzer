// Jev 分析是伺服器上的背景工作：由一次請求啟動，之後不依賴任何瀏覽器連線。
// 每一批分類完就把目前的標記存進 data/<uuid>/analysis.json（complete: false），
// 所以取消、失敗或伺服器被停掉，已經做完的批次都還在，可以接續或重跑。
import './env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { applyCorrections, buildSentences, CURRENT_UNITS, hasSentencePunctuation, markTrimmed, MIN_UNIT_CHARS } from '../shared/segment.ts';
import type { Candidate, Cue, Label, Run, Sentence } from '../shared/types.ts';
import { followUpTargets, judgmentKey, questionsToJudge, replyWindows, isQuestion, type Section } from '../shared/exchanges.ts';
import { classify, jevModel, judgeAnswers, judgeFollowUps, link, replyParents, type ClassifyItem } from './jev.ts';
import { settingNum } from './settings.ts';
import type { DefenseItem, ReplyItem } from './mock.ts';
import { CONTEXT_AFTER, CONTEXT_BEFORE, MAX_LINK_CANDIDATES, REPLY_QA, REPLY_RECENT } from './questions.ts';
import * as runs from './runs.ts';
import { state } from './state.ts';
import type { SplitResult } from './unit-split.ts';
import { currentTurns, groupsFrom, unitsOf } from './units.ts';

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
// units：句子單位的版本（沒有就是第 1 版；現在的是第 4 版，一件事一個單位）；ends：第 2 版（舊分析）要用的每個 cue 的句尾機率；
// groups：第 4 版每個單位開頭的 cue 編號
/** speakers.json 裡分析會用到的部分 */
export interface SpeakersFile {
  candidates?: Candidate[];
  corrections?: { from: string; to: string }[];
  segments?: { from: number; to: number; trimmed: boolean; reason: string | null }[];
  speakers: string[];
  sections?: Section[];
}
export interface BuildInput {
  transcript: { cues: Cue[] };
  speakers: SpeakersFile;
  units?: number;
  ends?: number[];
  marks?: string[];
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

export function buildItems({ transcript, speakers, units = 1, ends, marks, groups, minChars, contextBefore = CONTEXT_BEFORE, contextAfter = CONTEXT_AFTER }: BuildInput): Built {
  const cands = candidateLabels(speakers.candidates || []);
  const cues = markTrimmed(applyCorrections(transcript.cues, speakers.corrections || []), speakers.segments || []);
  const who = speakers.speakers.map((sp, i) => (cues[i]?.trimmed ? 'trimmed' : sp));
  const sents = buildSentences(cues, who, { version: units, ends, marks, groups, minChars });
  const ids = new Set(cands.map((c) => c.id));
  const name = (id: string): string => ({ mod: '主持人', other: '其他', trimmed: '略過內容' } as Record<string, string>)[id] ?? cands.find((c) => c.id === id)?.label ?? '未知';
  const items = sents
    .filter((s) => ids.has(s.speaker))
    .map((s) => ({
      id: s.id,
      speakerId: s.speaker,
      text: s.text,
      context: sents.slice(Math.max(0, s.idx - contextBefore), s.idx).map((p) => `${name(p.speaker)}：${p.text}`),
      contextAfter: sents.slice(s.idx + 1, s.idx + 1 + contextAfter).map((p) => `${name(p.speaker)}：${p.text}`),
    }));
  const fingerprint = createHash('sha1').update(JSON.stringify(items.map((i) => [i.id, i.speakerId, i.text]))).digest('hex');
  return { cands, sents, items, fingerprint, name, cues, who };
}

const progressOf = (phase: string, done: number, total: number) => ({ phase, done, total });

/** 一次分析用的設定：開始時從設定頁讀一次、存在 analysis.json，做到一半（或接續時）都用同一份 */
export interface AnalysisSettings {
  jevModel: string;
  concurrency: number;
  batch: number;
  contextBefore: number;
  contextAfter: number;
  minUnitChars: number;
}
/** 用存好的分析重建單位和前後文（摘要、發佈、改類別都用這個，單位才和分析時一樣） */
export const savedBuild = (a: { settings?: AnalysisSettings } | null | undefined) => ({ minChars: a?.settings?.minUnitChars, contextBefore: a?.settings?.contextBefore, contextAfter: a?.settings?.contextAfter });

interface JobInput {
  signal: AbortSignal;
  cfg: AnalysisSettings;
  labels: Map<string, Label>;
  tokens: number;
  mode: string;
  units: number;
  ends?: number[];
  marks?: string[];
  groups?: number[];
  split?: Omit<SplitResult, 'groups'>;
  source: BuildInput;
  /** 接續時已經做好的第三到第五階段 */
  done?: { replies?: [string, string | null][]; judgments?: [string, Judgment][]; followUps?: [string, FollowUp][] };
}

/** 一個問題、一位候選人：回答、隱含回答或沒有回答；沒有回答時的方式 */
export interface Judgment {
  answered: string;
  nonReply: string | null;
  confidence: number;
}
export interface FollowUp {
  kind: string;
  confidence: number;
}

async function runJob(runId: string, { signal, cfg, labels, tokens, mode, units, ends, marks, groups: savedGroups, split: savedSplit, source, done }: JobInput): Promise<void> {
  // 第 4 版的單位在「切分單位」那一步就切好了（startAnalysis 從 units.json 拿分組）；分析只依單位分類
  const groups = savedGroups;
  const split = savedSplit;
  const { cands, sents, items, fingerprint, name } = buildItems({ ...source, units, ends, marks, groups, minChars: cfg.minUnitChars, contextBefore: cfg.contextBefore, contextAfter: cfg.contextAfter });
  const BATCH = cfg.batch;
  const jev = { signal, model: cfg.jevModel, concurrency: cfg.concurrency };
  const candPayload = cands.map(({ id, number, name: n, label }) => ({ id, number, name: n, label }));
  const ids = new Set(cands.map((c) => c.id));
  const meta: { mode: string; model: string | undefined; tokens: number; at: string | undefined } = { mode, model: undefined, tokens, at: undefined };
  // 第三到第五階段（只有第 4 版）：回應哪一個單位、問題被回答了多少、追問
  const replies = new Map<string, string | null>(done?.replies ?? []);
  const judgments = new Map<string, Judgment>(done?.judgments ?? []);
  const followUps = new Map<string, FollowUp>(done?.followUps ?? []);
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
    settings: cfg,
    ...(ends ? { ends } : {}),
    ...(marks ? { marks } : {}),
    ...(groups ? { groups } : {}),
    ...(split ? { split } : {}),
    ...(units === 4 ? { replies: [...replies.entries()], judgments: [...judgments.entries()], followUps: [...followUps.entries()] } : {}),
  });
  const cancelled = () => Object.assign(new Error('已取消'), { cancelled: true });

  // 句尾機率、單位的分組先存起來：接續時不用再問
  if ((ends || groups) && !labels.size) await runs.updateStageFile(runId, 'analysis', body([], false));
  await runs.setProgress(runId, 'analysis', progressOf('classify', labels.size, items.length));
  const todo = items.filter((it) => !labels.has(it.id));
  for (let i = 0; i < todo.length; i += BATCH) {
    if (signal.aborted) throw cancelled();
    if (BATCH_DELAY_MS) await sleep(BATCH_DELAY_MS);
    const r = await classify(todo.slice(i, i + BATCH), candPayload, jev);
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
    const r = await link(defenses.slice(i, i + BATCH), candPayload, jev);
    for (const x of r.results) if (x?.attackId) links.set(x.id, x.attackId);
    meta.tokens += r.inputTokens || 0;
    if (signal.aborted) throw cancelled();
  }

  if (units === 4) {
    const linkList = [...links.entries()];
    const save = () => runs.updateStageFile(runId, 'analysis', body(linkList, false));
    const step = async <T, R>(phase: string, list: T[], run: (batch: T[]) => Promise<{ inputTokens?: number; results: (R | undefined)[] }>, keep: (x: R) => void) => {
      for (let i = 0; i < list.length; i += BATCH) {
        if (signal.aborted) throw cancelled();
        await runs.setProgress(runId, 'analysis', progressOf(phase, i, list.length));
        const r = await run(list.slice(i, i + BATCH));
        for (const x of r.results) if (x) keep(x);
        meta.tokens += r.inputTokens || 0;
        await save();
        if (signal.aborted) throw cancelled();
      }
    };
    const speechActOf = (id: string) => labels.get(id)?.speechAct;
    const isQ = (s: Sentence) => isQuestion(s, speechActOf);
    const parentOf = (id: string) => replies.get(id) ?? null;

    // 第三階段：每個候選人的單位在回應哪一個先前別人的單位（選項：最近別人的單位，加上最近別人的提問或攻擊）
    const replyItems: ReplyItem[] = sents
      .filter((s) => ids.has(s.speaker) && !replies.has(s.id))
      .map((s) => {
        const before = sents.slice(0, s.idx).filter((p) => p.speaker !== s.speaker && p.speaker !== 'trimmed');
        const recent = before.slice(-REPLY_RECENT);
        const qa = before.filter((p) => isQ(p) || labels.get(p.id)?.function === 'attack').slice(-REPLY_QA);
        const opts = [...new Set([...qa, ...recent])].sort((a, b) => a.idx - b.idx);
        return { id: s.id, speakerId: s.speaker, text: s.text, options: opts.map((p) => ({ id: p.id, speakerLabel: name(p.speaker), text: p.text })) };
      });
    for (const it of replyItems) if (!it.options.length) replies.set(it.id, null);
    await step('reply', replyItems.filter((it) => it.options.length), (b) => replyParents(b, candPayload, jev), (x) => replies.set(x.id, x.parentId));

    // 第四階段：每個問題，每位回答的候選人：有沒有回答、沒有回答時的方式
    const byId = new Map(sents.map((s) => [s.id, s]));
    const textOf = (ids2: string[]) => ids2.map((id) => byId.get(id)!.text).join('');
    const windows = replyWindows(sents, questionsToJudge(sents, source.speakers.sections, speechActOf, parentOf), [...ids], parentOf);
    const answerItems = windows.filter((w) => !judgments.has(judgmentKey(w.question, w.candidate))).map((w) => ({ key: judgmentKey(w.question, w.candidate), speakerId: w.candidate, question: byId.get(w.question)!.text, reply: textOf(w.units) }));
    await step('answer', answerItems, (b) => judgeAnswers(b, candPayload, jev), (x) => judgments.set(x.key, { answered: x.answered, nonReply: x.nonReply, confidence: x.confidence }));

    // 第五階段：提問的人聽完回答之後的反應
    const windowOf = new Map(windows.map((w) => [judgmentKey(w.question, w.candidate), w]));
    const followItems = followUpTargets(sents, windows, parentOf)
      .filter((f) => !followUps.has(f.unit))
      .map((f) => {
        const w = windowOf.get(judgmentKey(f.question, byId.get(f.reply)!.speaker));
        return { id: f.unit, speakerId: byId.get(f.unit)!.speaker, question: byId.get(f.question)!.text, reply: w ? textOf(w.units) : byId.get(f.reply)!.text, text: byId.get(f.unit)!.text };
      });
    await step('followup', followItems, (b) => judgeFollowUps(b, candPayload, jev), (x) => followUps.set(x.id, { kind: x.kind, confidence: x.confidence }));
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
  let groups: number[] | undefined = mode === 'continue' ? a?.groups : undefined;
  let split = mode === 'continue' ? a?.split : undefined;
  if (mode !== 'continue' && !hasSentencePunctuation(got.transcript.cues.map((c: Cue) => c.text).join(''))) {
    // 這份逐字稿是舊版做的（沒有標點）：新版的句子單位在標點切，切不出句子
    throw new runs.RunError('這份逐字稿沒有標點，無法切成句子；請用「來源」重新取得這部影片的逐字稿', 409);
  }
  if (units === 2 && !ends) throw new runs.RunError('這份分析缺少句尾資料，請重跑', 409);
  const source: BuildInput = { transcript: got.transcript, speakers: got.speakers };
  // 這次分析的設定：接續時用原本那份（單位和前後文才一樣），重跑時從設定頁讀；短句字數跟著切分單位那一步
  const cfg: AnalysisSettings =
    mode === 'continue' && a?.settings
      ? a.settings
      : { jevModel: jevModel(), concurrency: settingNum('JEV_CONCURRENCY'), batch: settingNum('ANALYSIS_BATCH'), contextBefore: settingNum('CONTEXT_BEFORE'), contextAfter: settingNum('CONTEXT_AFTER'), minUnitChars: got.units?.minUnitChars ?? MIN_UNIT_CHARS };
  // 第 4 版：分組來自「切分單位」這一步（每一輪都要有單位）；接續時用這份分析存好的分組，指紋才對得上
  if (units === 4 && !groups) {
    const { turns } = currentTurns(source, cfg.minUnitChars);
    const fromStep = st.units?.status === 'done' ? groupsFrom(got.units, turns) : null;
    if (!fromStep) {
      // 舊紀錄的「切分單位」標成做完、但其實沒有單位：改回還沒做，網頁會帶使用者去那一步
      if (st.units?.status === 'done') await runs.setStage(runId, 'units', { status: 'pending' });
      throw new runs.RunError('請先完成「切分單位」這一步', 409);
    }
    groups = fromStep;
    const asked = turns.filter((t) => t.cues.length > 1);
    split = { turns: asked.length, fallback: unitsOf(got.units, turns).filter((u, k) => turns[k].cues.length > 1 && u!.fallback).length, model: got.units?.model ?? null };
  }
  const built = buildItems({ ...source, units, ends, marks, groups, minChars: cfg.minUnitChars, contextBefore: cfg.contextBefore, contextAfter: cfg.contextAfter });
  if (!built.items.length) throw new runs.RunError('沒有候選人的發言可以分析', 409);

  const labels = new Map<string, Label>();
  let tokens = 0;
  if (mode === 'continue') {
    if (!a || a.complete !== false) throw new runs.RunError('沒有可以接續的分析，請重跑', 409);
    if (a.fingerprint !== built.fingerprint && !(units === 4 && !a.groups)) throw new runs.RunError('逐字稿或講者切分和這份分析不一樣，無法接續，請重跑', 409);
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

  const done = mode === 'continue' && a ? { replies: a.replies, judgments: a.judgments, followUps: a.followUps } : undefined;
  const job = () => runJob(runId, { signal: ac.signal, cfg, labels, tokens, mode, units, ends, marks, groups, split, source, done });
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
