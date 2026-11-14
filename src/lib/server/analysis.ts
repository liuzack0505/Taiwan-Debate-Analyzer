// Jev 分析是伺服器上的背景工作：由一次請求啟動，之後不依賴任何瀏覽器連線。
// 每一批分類完就把目前的標記存進 data/<uuid>/analysis.json（complete: false），
// 所以取消、失敗或伺服器被停掉，已經做完的批次都還在，可以接續或重跑。
import './env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { applyCorrections, buildSentences, CURRENT_UNITS, hasSentencePunctuation, markTrimmed, MIN_UNIT_CHARS } from '../shared/segment.ts';
import type { Candidate, Cue, Label, Point, Run, Sentence } from '../shared/types.ts';
import { exchangeView, judgmentKey, replyWindows, sameSections, type Section } from '../shared/exchanges.ts';
import { classify, cutText, hostActs, jevModel, judgeAnswers, judgeFollowUps, mapPool, type ClassifyItem, type HostItem } from './jev.ts';
import { settingNum } from './settings.ts';
import { POINT_ID, type LabelEdits } from '../shared/label-edits.ts';
import { mockLinks, mockPoints } from './mock.ts';
import { findPoints } from './discussion-points.ts';
import { buildClassifyQuestions, buildFollowUpQuestion, CONTEXT_AFTER, CONTEXT_BEFORE } from './questions.ts';
import { applyFollowUpRecheck, applyJudgmentRecheck, applyLabelRecheck, canRecheck, judgmentQuestions, lowFields, recheckAll, recheckModel, type RecheckItem } from './recheck.ts';
import { candidateTurns, canLink, linkConcurrency, linkIndex, linkModel, linkTranscript, linkTurn, roleName, type LinkUnit } from './reply-links.ts';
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

// 從這筆分析存好的逐字稿與講者結果，重建要分類的單位（第 4 版，一件事一個單位；和網頁看到的是同一份）
// groups：每個單位開頭的 cue 編號（沒有就是一句一個單位）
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

export function buildItems({ transcript, speakers, groups, minChars, contextBefore = CONTEXT_BEFORE, contextAfter = CONTEXT_AFTER }: BuildInput): Built {
  const cands = candidateLabels(speakers.candidates || []);
  const cues = markTrimmed(applyCorrections(transcript.cues, speakers.corrections || []), speakers.segments || []);
  const who = speakers.speakers.map((sp, i) => (cues[i]?.trimmed ? 'trimmed' : sp));
  const sents = buildSentences(cues, who, { version: CURRENT_UNITS, groups, minChars });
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
  /** 找回應連結的模型；null 是模擬（模擬模式或沒有 OpenRouter 金鑰） */
  linkModel: string | null;
  linkConcurrency: number;
  /** 信心門檻（0 到 1）：Jev 的信心低於它的答案交給複查模型重選；開始時讀一次 */
  lowConfidence: number;
  /** 複查低信心的模型；null 是不複查（模擬模式或沒有 OpenRouter 金鑰） */
  recheckModel: string | null;
}
/** 用存好的分析重建單位和前後文（摘要、發佈、改類別都用這個，單位才和分析時一樣） */
export const savedBuild = (a: { settings?: AnalysisSettings } | null | undefined) => ({ minChars: a?.settings?.minUnitChars, contextBefore: a?.settings?.contextBefore, contextAfter: a?.settings?.contextAfter });

interface JobInput {
  signal: AbortSignal;
  cfg: AnalysisSettings;
  labels: Map<string, Label>;
  tokens: number;
  mode: string;
  groups: number[];
  split?: Omit<SplitResult, 'groups'>;
  source: BuildInput;
  /** 接續時已經做好的第二到第五階段，和回應連結的花費 */
  done?: { hostActs?: [string, HostAct][]; replies?: [string, string | null][]; points?: Point[]; judgments?: [string, Judgment][]; followUps?: [string, FollowUp][]; linkCost?: number };
  /** 接續或只重做回應時：存著的分類是哪個服務、哪個模型做的（這次沒有再分類就照舊） */
  savedMeta?: { mode?: string; model?: string };
}

/** 一個問題、一位候選人：回答、隱含回答或沒有回答；沒有回答時的方式 */
export interface Judgment {
  answered: string;
  nonReply: string | null;
  confidence: number;
  /** 沒有回答時，「哪一種不回答」的信心（Jev 的；沒有回答才有） */
  nonReplyConfidence?: number;
  /** 複查模型重選過：Jev 原本的答案（有這個欄位就是問過了） */
  recheck?: { answered: string; nonReply: string | null };
}
export interface FollowUp {
  kind: string;
  confidence: number;
  /** 複查模型重選過：Jev 原本的種類 */
  recheck?: { kind: string };
}
/** 主持人或媒體的一個單位：提問、程序或背景 */
export interface HostAct {
  act: string;
  confidence: number;
}

async function runJob(runId: string, { signal, cfg, labels, tokens, mode, groups, split, source, done, savedMeta }: JobInput): Promise<void> {
  // 單位在「切分單位」那一步就切好了（startAnalysis 從 units.json 拿分組）；分析只依單位分類
  const { cands, sents, items, fingerprint, name } = buildItems({ ...source, groups, minChars: cfg.minUnitChars, contextBefore: cfg.contextBefore, contextAfter: cfg.contextAfter });
  const BATCH = cfg.batch;
  const jev = { signal, model: cfg.jevModel, concurrency: cfg.concurrency };
  const candPayload = cands.map(({ id, number, name: n, label }) => ({ id, number, name: n, label }));
  const ids = new Set(cands.map((c) => c.id));
  const meta: { mode: string; model: string | undefined; tokens: number; at: string | undefined; linkModel: string | null; linkCost: number } = { mode: savedMeta?.mode ?? mode, model: savedMeta?.model, tokens, at: undefined, linkModel: cfg.linkModel, linkCost: done?.linkCost ?? 0 };
  // 回應那幾個階段用的段落（開始時讀的）：和講者那一步現在的段落不一樣，網頁就把回應的結果標成過時
  const sections = source.speakers.sections ?? null;
  // 第二到第五階段：主持人和媒體的單位是不是提問、回應哪一個單位、問題被回答了多少、追問
  const hosts = new Map<string, HostAct>(done?.hostActs ?? []);
  const replies = new Map<string, string | null>(done?.replies ?? []);
  const judgments = new Map<string, Judgment>(done?.judgments ?? []);
  const followUps = new Map<string, FollowUp>(done?.followUps ?? []);
  // 討論點：有這個欄位（空的也算）就是做完了，接續時不再問
  let points: Point[] | null = done?.points ?? null;
  // freshPoints：討論點剛做好，編號是新的，使用者之前改的討論點和標題不再對得上
  const body = (complete: boolean, freshPoints = false) => (cur: { overrides?: unknown[]; edits?: unknown } | null) => ({
    candidates: candPayload,
    labels: [...labels.entries()],
    overrides: cur?.overrides ?? [], // 使用者中途改的類別不會被蓋掉
    edits: freshPoints ? withoutPointEdits(cur?.edits) : (cur?.edits ?? {}), // 改的細節也一樣
    meta: { ...meta, at: new Date().toISOString() },
    complete,
    fingerprint,
    units: CURRENT_UNITS,
    settings: cfg,
    groups,
    ...(split ? { split } : {}),
    sections,
    hostActs: [...hosts.entries()],
    replies: [...replies.entries()],
    ...(points ? { points } : {}),
    judgments: [...judgments.entries()],
    followUps: [...followUps.entries()],
  });
  const cancelled = () => Object.assign(new Error('已取消'), { cancelled: true });

  // 單位的分組先存起來：接續時用同一份
  if (!labels.size) await runs.updateStageFile(runId, 'analysis', body(false));
  await runs.setProgress(runId, 'analysis', progressOf('classify', labels.size, items.length));
  const todo = items.filter((it) => !labels.has(it.id));
  // 這次一句都沒有分類（只重做回應，或接續時只剩回應的階段）：類別沒變，做完時政見摘要留著
  const keepLater = todo.length === 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    if (signal.aborted) throw cancelled();
    if (BATCH_DELAY_MS) await sleep(BATCH_DELAY_MS);
    const r = await classify(todo.slice(i, i + BATCH), candPayload, jev);
    for (const x of r.results) if (x) labels.set(x.id, x);
    meta.tokens += r.inputTokens || 0;
    meta.mode = r.mode;
    meta.model = r.model;
    await runs.updateStageFile(runId, 'analysis', body(false));
    await runs.setProgress(runId, 'analysis', progressOf('classify', labels.size, items.length));
    if (signal.aborted) throw cancelled();
  }
  if (labels.size < items.length || items.some((it) => !labels.has(it.id))) throw new Error('分析結果不完整');

  const save = () => runs.updateStageFile(runId, 'analysis', body(false));
  const step = async <T, R>(phase: string, list: T[], run: (batch: T[]) => Promise<{ inputTokens?: number; results: (R | undefined)[] }>, keep: (x: R) => void) => {
    for (let i = 0; i < list.length; i += BATCH) {
      if (signal.aborted) throw cancelled();
      if (BATCH_DELAY_MS) await sleep(BATCH_DELAY_MS);
      await runs.setProgress(runId, 'analysis', progressOf(phase, i, list.length));
      const r = await run(list.slice(i, i + BATCH));
      for (const x of r.results) if (x) keep(x);
      meta.tokens += r.inputTokens || 0;
      await save();
      if (signal.aborted) throw cancelled();
    }
  };
  const kept = sents.filter((s) => s.speaker !== 'trimmed');
  const role = roleName(cands);
  const line = (p: Sentence) => `${role(p.speaker)}：${p.text}`;

  // 第二階段：主持人和媒體的每個單位是提問、程序還是背景（前後文和分類一樣多）
  const hostItems: HostItem[] = kept
    .map((s, k) => ({ s, k }))
    .filter(({ s }) => !ids.has(s.speaker) && !hosts.has(s.id))
    .map(({ s, k }) => ({ id: s.id, speaker: role(s.speaker), text: s.text, context: kept.slice(Math.max(0, k - cfg.contextBefore), k).map(line), contextAfter: kept.slice(k + 1, k + 1 + cfg.contextAfter).map(line) }));
  await step('host', hostItems, (b) => hostActs(b, jev), (x) => hosts.set(x.id, { act: x.act, confidence: x.confidence }));

  // 複查：Jev 信心低於門檻的答案，由複查模型讀整場逐字稿重選（沒有複查模型就跳過）。放在回應連結之前：連結的種類、要判斷的問題和追問都看新的分類
  const low = cfg.lowConfidence;
  const speechActOf = (id: string) => labels.get(id)?.speechAct;
  const hostActOf = (id: string) => hosts.get(id)?.act;
  const parentOf = (id: string) => replies.get(id) ?? null;
  const recheckCtx = () => ({ units: sents as LinkUnit[], sections: source.speakers.sections, hostActOf: (id: string) => hosts.get(id)?.act, nameOf: role });
  const recheckPass = async (phase: string, items: RecheckItem[], apply: (id: string, answers: Record<string, string>) => void) => {
    if (!cfg.recheckModel || !items.length) return;
    if (signal.aborted) throw cancelled();
    await runs.setProgress(runId, 'analysis', progressOf(phase, 0, Math.ceil(items.length / BATCH)));
    await recheckAll(items, linkTranscript(recheckCtx()), {
      signal,
      model: cfg.recheckModel,
      batch: BATCH,
      concurrency: cfg.linkConcurrency,
      onBatch: async (b, done, total) => {
        meta.linkCost = (meta.linkCost ?? 0) + b.cost;
        for (const [id, got] of b.answers) apply(id, got);
        await save();
        await runs.setProgress(runId, 'analysis', progressOf(phase, done, total));
      },
    });
  };
  const byUnit = new Map(sents.map((s) => [s.id, s]));
  const labelItems: RecheckItem[] = [];
  for (const [id, l] of labels) {
    const u = byUnit.get(id);
    const fields = lowFields(l, low);
    if (!u || !fields.length) continue;
    const all = buildClassifyQuestions(u.speaker, cands);
    labelItems.push({ id, state: { candidates: cands.map((c) => c.label), speaker: cands.find((c) => c.id === u.speaker)?.label ?? u.speaker, sentence: u.text }, questions: Object.fromEntries(fields.map((f) => [f.qid, all[f.qid]])) });
  }
  await recheckPass('recheck-labels', labelItems, (id, got) => labels.set(id, applyLabelRecheck(labels.get(id)!, got)));

  const view = () => exchangeView(sents, source.speakers.sections, { speechActOf, hostActOf, isAttack: (id) => labels.get(id)?.function === 'attack', parentOf });

  // 第三階段：每一輪候選人的發言，模型讀整場逐字稿找出每個單位回應哪一個單位（只留第一個上層）；做完一輪存一次。
  // 第一輪先單獨送（寫進快取），其他的同時送；模擬模式或沒有金鑰：只看輪次的結構
  const ctx = { units: sents as LinkUnit[], sections: source.speakers.sections, hostActOf, nameOf: role };
  const todoTurns = candidateTurns(ctx.units).filter((t) => t.some((u) => !replies.has(u.id)));
  if (!cfg.linkModel) {
    for (const [id, p] of mockLinks(view(), (id) => labels.get(id))) if (!replies.has(id)) replies.set(id, p);
    await save();
  } else if (todoTurns.length) {
    const transcript = linkTranscript(ctx);
    const index = linkIndex(ctx);
    let doneTurns = 0;
    await runs.setProgress(runId, 'analysis', progressOf('link', 0, todoTurns.length));
    // 一輪失敗（OpenRouter 自己重試之後還是不行）就停掉其他輪，分析失敗；做完的輪次已經存了，接續時只做剩下的
    const stop = new AbortController();
    const onAbort = () => stop.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    let failure: unknown = null;
    const one = async (t: LinkUnit[]) => {
      if (stop.signal.aborted) return;
      try {
        const r = await linkTurn(t, transcript, index, role(t[0].speaker), { signal: stop.signal, model: cfg.linkModel! });
        meta.linkCost = (meta.linkCost ?? 0) + r.cost;
        // 別的輪失敗時已經回來的結果也存（花了錢）；工作要等每一輪都停了才結束，所以不會在失敗之後才寫
        for (const [id, p] of r.parents) if (!replies.has(id)) replies.set(id, p);
        await save();
        await runs.setProgress(runId, 'analysis', progressOf('link', ++doneTurns, todoTurns.length));
      } catch (e) {
        failure ??= e;
        stop.abort();
      }
    };
    await one(todoTurns[0]);
    if (!failure) await mapPool(todoTurns.slice(1), cfg.linkConcurrency, one, stop.signal);
    signal.removeEventListener('abort', onAbort);
    if (signal.aborted) throw cancelled();
    if (failure) throw failure;
  }

  // 討論點：整場逐字稿一個請求，把談同一件事的單位放在一起（一個單位可以在好幾個）。模擬模式或沒有金鑰：連在一起的單位是一個討論點
  if (!points) {
    if (signal.aborted) throw cancelled();
    await runs.setProgress(runId, 'analysis', progressOf('points', 0, 1));
    if (!cfg.linkModel) points = mockPoints(kept, parentOf);
    else {
      const r = await findPoints(linkTranscript(ctx), linkIndex(ctx), { signal, model: cfg.linkModel }).catch((e) => {
        if (signal.aborted) throw cancelled();
        throw e;
      });
      meta.linkCost = (meta.linkCost ?? 0) + r.cost;
      points = r.points;
    }
    await runs.updateStageFile(runId, 'analysis', body(false, true));
    if (signal.aborted) throw cancelled();
  }

  // 第四階段：每個問題，每位回答的候選人：有沒有回答、沒有回答時的方式。
  // 問題：交叉詰問提問輪次裡的問題、主持人和媒體的問題，和申論裡有人回應的問題
  const ex = view();
  const byId = new Map(sents.map((s) => [s.id, s]));
  const textOf = (ids2: string[]) => ids2.map((id) => byId.get(id)!.text).join('');
  const windows = replyWindows(ex.units, ex.questionsToJudge(), [...ids], parentOf);
  const answerItems = windows.filter((w) => !judgments.has(judgmentKey(w.question, w.candidate))).map((w) => ({ key: judgmentKey(w.question, w.candidate), speakerId: w.candidate, question: byId.get(w.question)!.text, reply: textOf(w.units) }));
  await step('answer', answerItems, (b) => judgeAnswers(b, candPayload, jev), (x) => judgments.set(x.key, { answered: x.answered, nonReply: x.nonReply, confidence: x.confidence, ...(x.nonReplyConfidence !== undefined ? { nonReplyConfidence: x.nonReplyConfidence } : {}) }));
  const answerRecheck: RecheckItem[] = windows.flatMap((w) => {
    const key = judgmentKey(w.question, w.candidate);
    const j = judgments.get(key);
    const ask = j ? judgmentQuestions(j, low) : null;
    if (!j || !ask) return [];
    const who = cands.find((c) => c.id === w.candidate)?.label ?? w.candidate;
    return [{ id: key, where: `問題單位 ${w.question}；${who}的回答單位 ${w.units.join('、')}`, state: { speaker: who, question: cutText(byId.get(w.question)!.text), reply: cutText(textOf(w.units)) }, questions: ask }];
  });
  await recheckPass('recheck-answers', answerRecheck, (id, got) => judgments.set(id, applyJudgmentRecheck(judgments.get(id)!, got)));

  // 第五階段：種類是追問的連結：提問的人聽完回答之後的反應
  const windowOf = new Map(windows.map((w) => [judgmentKey(w.question, w.candidate), w]));
  const followItems = ex
    .followUpTargets()
    .filter((f) => !followUps.has(f.unit))
    .map((f) => {
      const w = windowOf.get(judgmentKey(f.question, byId.get(f.reply)!.speaker));
      return { id: f.unit, speakerId: byId.get(f.unit)!.speaker, question: byId.get(f.question)!.text, reply: w ? textOf(w.units) : byId.get(f.reply)!.text, text: byId.get(f.unit)!.text };
    });
  await step('followup', followItems, (b) => judgeFollowUps(b, candPayload, jev), (x) => followUps.set(x.id, { kind: x.kind, confidence: x.confidence }));
  const followRecheck: RecheckItem[] = ex.followUpTargets().flatMap((f) => {
    const cur = followUps.get(f.unit);
    if (!cur || cur.recheck || cur.confidence >= low) return [];
    const w = windowOf.get(judgmentKey(f.question, byId.get(f.reply)!.speaker));
    const who = cands.find((c) => c.id === byId.get(f.unit)!.speaker)?.label ?? byId.get(f.unit)!.speaker;
    return [{ id: f.unit, where: `提問的人的問題單位 ${f.question}；回答單位 ${w ? w.units.join('、') : f.reply}`, state: { speaker: who, question: cutText(byId.get(f.question)!.text), reply: cutText(w ? textOf(w.units) : byId.get(f.reply)!.text), sentence: byId.get(f.unit)!.text }, questions: buildFollowUpQuestion() }];
  });
  await recheckPass('recheck-followups', followRecheck, (id, got) => followUps.set(id, applyFollowUpRecheck(followUps.get(id)!, got)));
  await runs.completeStage(runId, 'analysis', body(true), { keepLater });
}

// mode: 'restart' 從第 1 批重跑（丟掉舊結果）；'continue' 只做還沒做的（分類、回應的階段）；
// 使用者的修正拿掉討論點的部分（單位的 points、討論點的標題）：討論點重做之後編號不一樣
export function withoutPointEdits(edits: unknown): LabelEdits {
  const out: LabelEdits = {};
  for (const [k, e] of Object.entries((edits ?? {}) as LabelEdits)) {
    if (POINT_ID.test(k)) continue;
    const { points: _points, ...rest } = e;
    if (Object.keys(rest).length) out[k] = rest;
  }
  return out;
}

// 'replies' 只重做回應的五個階段（主持人和媒體的作用、回應連結、討論點、回答的判斷、追問）：單位、分類和使用者的修正都留著，不再問分類
export const ANALYSIS_MODES = ['restart', 'continue', 'replies'];
export async function startAnalysis(runId: string, { mode = 'restart' }: { mode?: string } = {}): Promise<Run> {
  if (!ANALYSIS_MODES.includes(mode)) throw new runs.RunError("mode 必須是 'restart'、'continue' 或 'replies'", 400);
  if (jobs.has(runId)) throw new runs.RunError('這筆分析正在進行中', 409);
  const got = await runs.getRun(runId);
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers) throw new runs.RunError('請先完成抓字幕和切分講者', 409);

  // 重跑：分組來自「切分單位」這一步；接續和只重做回應：用這份分析存好的分組，單位和指紋才對得上
  const a = got.analysis;
  // 只重做回應：要有一份分析（單位的分組存在裡面）
  if (mode === 'replies' && !a?.groups) throw new runs.RunError('沒有可以只重做回應的分析，請按「開始分析」', 409);
  const keep = mode === 'continue' || mode === 'replies'; // 用這份分析存好的單位
  let groups: number[] | undefined = keep ? a?.groups : undefined;
  let split = keep ? a?.split : undefined;
  if (mode === 'restart' && !hasSentencePunctuation(got.transcript.cues.map((c: Cue) => c.text).join(''))) {
    // 單位從強標點切出的句子開始，沒有標點就切不出句子
    throw new runs.RunError('這份逐字稿沒有標點，無法切成句子；請用「來源」重新取得這部影片的逐字稿', 409);
  }
  const source: BuildInput = { transcript: got.transcript, speakers: got.speakers };
  // 這次分析的設定：接續時用原本那份（單位和前後文才一樣），重跑時從設定頁讀；短句字數跟著切分單位那一步
  // 只重做回應：單位和分類的前後文照這份分析的（單位才一樣），模型和流程參數用現在的（換模型、改設定就是要重做的原因）
  const now: AnalysisSettings = { jevModel: jevModel(), concurrency: settingNum('JEV_CONCURRENCY'), batch: settingNum('ANALYSIS_BATCH'), contextBefore: settingNum('CONTEXT_BEFORE'), contextAfter: settingNum('CONTEXT_AFTER'), minUnitChars: got.units?.minUnitChars ?? MIN_UNIT_CHARS, linkModel: canLink() ? linkModel() : null, linkConcurrency: linkConcurrency(), lowConfidence: settingNum('LOW_CONFIDENCE') / 100, recheckModel: canRecheck() ? recheckModel() : null };
  const cfg: AnalysisSettings =
    mode === 'continue' && a?.settings
      ? a.settings
      : mode === 'replies' && a?.settings
        ? { ...now, minUnitChars: a.settings.minUnitChars, contextBefore: a.settings.contextBefore, contextAfter: a.settings.contextAfter }
        : now;
  // 重跑：分組來自「切分單位」這一步（每一輪都要有單位）
  if (mode === 'restart') {
    const { turns } = currentTurns(source, cfg.minUnitChars);
    const fromStep = st.units?.status === 'done' ? groupsFrom(got.units, turns) : null;
    if (!fromStep) {
      // 「切分單位」標成做完、但有輪次沒有單位：改回還沒做，網頁會帶使用者去那一步
      if (st.units?.status === 'done') await runs.setStage(runId, 'units', { status: 'pending' });
      throw new runs.RunError('請先完成「切分單位」這一步', 409);
    }
    groups = fromStep;
    const asked = turns.filter((t) => t.cues.length > 1);
    split = { turns: asked.length, fallback: unitsOf(got.units, turns).filter((u, k) => turns[k].cues.length > 1 && u!.fallback).length, model: got.units?.model ?? null };
  }
  const built = buildItems({ ...source, groups, minChars: cfg.minUnitChars, contextBefore: cfg.contextBefore, contextAfter: cfg.contextAfter });
  if (!built.items.length) throw new runs.RunError('沒有候選人的發言可以分析', 409);

  const labels = new Map<string, Label>();
  let tokens = 0;
  if (mode === 'continue') {
    if (!a?.groups || a.complete !== false) throw new runs.RunError('沒有可以接續的分析，請重跑', 409);
    if (a.fingerprint !== built.fingerprint) throw new runs.RunError('逐字稿或講者切分和這份分析不一樣，無法接續，請重跑', 409);
    for (const [id, l] of a.labels) labels.set(id, l);
    tokens = a.meta?.tokens ?? 0;
  }
  if (mode === 'replies') {
    if (a.fingerprint !== built.fingerprint) throw new runs.RunError('逐字稿或講者切分和這份分析不一樣，無法只重做回應，請重新分析', 409);
    for (const [id, l] of a.labels) labels.set(id, l);
    const missing = built.items.filter((it) => !labels.has(it.id)).length;
    if (missing) throw new runs.RunError(`還有 ${missing} 句沒有分類，請先按「開始分析」接著分類`, 409);
    tokens = a.meta?.tokens ?? 0;
  }

  await runs.setStage(runId, 'analysis', { status: 'running' }); // 已在進行中會丟 409，不會開第二份工作
  const ac = new AbortController();
  jobs.set(runId, { abort: ac });
  try {
    if (mode === 'restart') {
      await runs.discardStageFile(runId, 'analysis');
      // 重跑會重新分類，舊的政見摘要不再對：一開始就作廢（不等分析做完），和網頁一致
      if (st.summary?.status !== 'pending') await runs.setStage(runId, 'summary', { status: 'pending' });
      await runs.discardStageFile(runId, 'summary');
    }
    // 只重做回應：舊的回應結果先拿掉（分類、使用者的修正留著），取消之後就是一份可以接續的部分結果
    // 討論點會有新的編號：使用者改的討論點和標題也拿掉
    if (mode === 'replies') await runs.updateStageFile(runId, 'analysis', (cur) => ({ ...cur, complete: false, hostActs: [], replies: [], points: undefined, judgments: [], followUps: [], edits: withoutPointEdits(cur?.edits), meta: { ...cur?.meta, linkCost: 0 } }));
    await runs.setProgress(runId, 'analysis', progressOf('classify', labels.size, built.items.length));
  } catch (e) {
    jobs.delete(runId);
    await runs.setStage(runId, 'analysis', { status: 'failed', error: (e as Error).message }).catch(() => {});
    throw e;
  }

  // 接續：存好的回應結果留著；但段落在那之後改過了，回應連結、判斷和追問要用現在的段落重做（主持人和媒體的作用不看段落，留著）
  const done =
    mode === 'continue' && a
      ? sameSections(a.sections, source.speakers.sections)
        ? { hostActs: a.hostActs, replies: a.replies, points: a.points, judgments: a.judgments, followUps: a.followUps, linkCost: a.meta?.linkCost }
        : { hostActs: a.hostActs }
      : undefined;
  const savedMeta = keep && a?.meta ? { mode: a.meta.mode, model: a.meta.model } : undefined;
  const job = () => runJob(runId, { signal: ac.signal, cfg, labels, tokens, mode, groups: groups!, split, source, done, savedMeta });
  job()
    .catch((e: Error & { cancelled?: boolean }) => {
      const counts = `已標記 ${labels.size} / 預期 ${built.items.length} 句`;
      if (!e.cancelled) runs.logJobError(e);
      return runs.setStage(runId, 'analysis', { status: 'failed', error: e.cancelled ? `已取消（${counts}）` : `${e.message}（${counts}）` });
    })
    .catch(runs.logJobError)
    .finally(() => jobs.delete(runId));
  return (await runs.getRun(runId)).run;
}

export function cancelAnalysis(runId: string): void {
  const job = jobs.get(runId);
  if (!job) throw new runs.RunError('這筆分析沒有正在進行的工作', 404);
  job.abort.abort();
}
