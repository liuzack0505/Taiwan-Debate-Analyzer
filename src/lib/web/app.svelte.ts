import { goto } from '$app/navigation';
import { SvelteMap } from 'svelte/reactivity';
import {
  markTrimmed,
  MIN_UNIT_CHARS,
  MOD,
  moveTurnPoint,
  OTHER,
  placeTurnPoint,
  removeTurnPoint,
  segmentsFromMarks,
  SKIP,
  speakersFromMarks,
} from '#lib/rule/segment.ts';
import { fillNumbers, moveCandidate, nextNumber } from '#lib/rule/candidates.ts';
import { trimEdit, withEdits, type LabelEdit } from '#lib/rule/label-edits.ts';
import { exchangeView, pointChains, pointsOf, type Section } from '#lib/rule/exchanges.ts';
import { unitPlan, type UnitPlan, type UnitsFile } from '#lib/rule/units.ts';

const EMPTY_PLAN: UnitPlan = {
  minChars: 0,
  turns: [],
  have: [],
  groups: null,
  complete: false,
  units: [],
  asked: 0,
  fallback: 0,
};
import { policyInputs, staleCandidates } from '#lib/rule/policy.ts';
import {
  analyzeInfo,
  classifierOf,
  redoExchangesInfo,
  speakersInfo,
  splitStatus,
  summaryInfo,
  type SplitState,
} from './step-info.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Progress } from '#lib/definition/type/run.ts';
import type { Candidate, Mark, Segment } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Point, Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { Catalog, type RunSummary } from './catalog.svelte.ts';
import { STAGES } from '#lib/definition/stages.ts';
import { liveView, type AnalysisView } from './shared/utils/analysis-view.ts';
import {
  defaultStep,
  progressText,
  redoWarning,
  STEP_LABEL,
  type ResultsTab,
  type StepId,
  stepStates,
  type StepState,
} from './util.ts';
import { StepJob, type LoadedRun } from './step-job.svelte.ts';
import { NewRun } from './workspace/source/states/new-run.svelte.ts';
import { Assignment } from './workspace/speakers/states/assignment.svelte.ts';
import { Results } from './workspace/analysis/states/results.svelte.ts';
import { DebouncedSave } from './debounced-save.svelte.ts';
import { unitsAsAnalysed, type SavedRun } from '#lib/rule/saved-run.ts';
import { api, labeled, whoOf } from './util.ts';

type Split = SplitState;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function analysisProgressText(p: Progress | null): string {
  if (!p?.total) return '分析開始中…';
  if (p.phase === 'split') return `切分單位 ${p.done} / ${p.total} 輪發言（可以關掉網頁，伺服器會繼續跑）`;
  if (p.phase === 'exchange') return `找出每個單位回應誰 ${p.done} / ${p.total} 輪（可以關掉網頁，伺服器會繼續跑）`;
  if (p.phase === 'points') return '整理討論點（約一分鐘；可以關掉網頁，伺服器會繼續跑）';
  if (p.phase === 'recheck-labels') return `複查低信心的分類 ${p.done} / ${p.total} 批`;
  return `分類中 ${p.done} / ${p.total} 句（可以關掉網頁，伺服器會繼續跑）`;
}

export interface SourceInfo {
  videoId?: string;
  title?: string;
  lang?: string | null;
  auto?: boolean | null;
  via?: string | null;
}

export class AppState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config = $state<any>(null);
  runId = $state<string | null>(null);
  view = $state<'home' | 'new' | 'run' | 'settings' | 'explore'>('home');
  stepPick = $state<StepId | null>(null);
  catalog = new Catalog({ api, onStages: (id, before, after) => this.#stagesChanged(id, before, after) });

  newRun: NewRun = new NewRun({
    api,
    nextGeneration: () => ++this.#loadToken,
    generation: () => this.#loadToken,
    reference: () => this.reference,
    loadRuns: () => this.catalog.loadRuns(),
    started: () => void (this.jobs.transcript.running = true),
    transcribing: (runId) => this.#transcribing(runId),
  });
  reference = $state('');

  source = $state<SourceInfo | null>(null);
  showSteps = $state(false);
  assignment: Assignment = new Assignment({
    api,
    runId: () => this.runId,
    generation: () => this.#loadToken,
    busyExcept: (stage) => this.busyExcept(stage),
    hasAnalysis: () => this.hasAnalysis,
    applyRun: (run) => this.applyRun(run),
    clearResults: () => this.#clearResults(),
    localStage: (stage, status, error) => this.localStage(stage, status, error),
    loadRuns: () => void this.catalog.loadRuns(),
    videoId: () => this.source?.videoId,
  });

  results = new Results({ api, runId: () => this.runId, candidates: () => this.assignment.candidates });
  resultsTab = $state<ResultsTab>('stats');
  analysis: AnalysisView = liveView(this);
  showResults = $state(false);
  filter = $state({ cand: 'all', fn: 'all', low: false });

  unitsFile = $state<UnitsFile | null>(null);

  #transcriptToken = -1; // 開始看著轉錄時的載入編號：換了一筆就不再動畫面
  #patchRun = (g: LoadedRun) => this.catalog.patch(g.run.id, g.run.stages);
  #current = (id: string) => id === this.runId;
  jobs = {
    transcript: new StepJob({
      stage: 'transcript',
      api,
      runId: () => this.runId,
      isCurrent: () => this.#transcriptToken === this.#loadToken,
      setStage: (st) => this.localStage('transcript', st),
      describe: (p) => progressText(p),
      onLoaded: () => void this.catalog.loadRuns(),
      onDone: async (g, st) => {
        if (st.status === 'failed') return this.newRun.setStatus(`轉錄失敗：${st.error || ''}`, true);
        this.newRun.setStatus(`讀到 ${g.transcript?.cues?.length ?? 0} 段字幕`);
        await this.openRun(g.run.id, g, { watched: true });
      },
    }),
    units: new StepJob({
      stage: 'units',
      api,
      runId: () => this.runId,
      isCurrent: this.#current,
      setStage: (st) => this.localStage('units', st),
      describe: (p) => (p?.total ? `切分中 ${p.done ?? 0} / ${p.total} 輪` : '切分中…'),
      before: () => this.assignment.flushSave(),
      onStarted: (run) => this.applyRun(run),
      onLoaded: this.#patchRun,
      onDone: (g) => {
        this.unitsFile = g.units ?? null;
        void this.catalog.loadRuns();
      },
    }),
    analysis: new StepJob({
      stage: 'analysis',
      api,
      runId: () => this.runId,
      isCurrent: this.#current,
      setStage: (st) => this.localStage('analysis', st),
      describe: analysisProgressText,
      failText: (e) => `分析中斷：${e}`,
      before: () => this.assignment.flushSave(),
      after: (b) => {
        if (b.mode === 'restart') this.#clearResults();
        if (b.mode === 'exchanges') this.results.dropExchanges();
      },
      onStarted: (run) => this.applyRun(run),
      onLoaded: this.#patchRun,
      onDone: (g) => {
        this.results.apply(g);
        this.results.summary = g.summary ?? null; // 分類改了，伺服器會作廢政見摘要
        if (this.results.labels.size) this.showResults = true;
        void this.catalog.loadRuns();
      },
    }),
    summary: new StepJob({
      stage: 'summary',
      api,
      runId: () => this.runId,
      isCurrent: this.#current,
      setStage: (st) => this.localStage('summary', st),
      describe: (p) =>
        `進行中${p?.total ? `（第 ${Math.min((p.done ?? 0) + 1, p.total)} / ${p.total} 位候選人）` : ''}`,
      before: async () => {
        if (this.view === 'run' && !this.stepPick) this.stepPick = 'summary'; // 摘要做完時留在政見摘要這一步，不要自己換到分析結果
        await this.assignment.flushSave();
        await this.results.flushOverrides();
      },
      after: (b) => {
        if (b.mode === 'restart') this.results.summary = null;
      },
      onStarted: (run) => this.applyRun(run),
      onLoaded: this.#patchRun,
      onDone: (g) => {
        this.results.summary = g.summary ?? null;
        void this.catalog.loadRuns();
      },
    }),
  };
  #allJobs = () => Object.values(this.jobs);
  busy = $derived.by(() => this.busyExcept(null));
  busyExcept(stage: 'speakers' | null): string | null {
    const job = this.#allJobs().find((j) => j.running);
    if (job) return STEP_LABEL[job.stage === 'transcript' ? 'source' : job.stage];
    if (stage !== 'speakers' && (this.assignment.split.state === 'running' || this.assignment.suggesting))
      return STEP_LABEL.speakers;
    return null;
  }
  canRedoExchanges = $derived(
    this.results.sentences.length > 0 &&
      this.results.labelsComplete &&
      !this.jobs.analysis.running &&
      !this.jobs.summary.running,
  );

  #loadToken = 0; // 每次打開／載入別筆就加一：舊的回應不再改畫面

  cands = $derived(labeled(this.assignment.candidates));
  who = (id: string) => whoOf(this.assignment.candidates, id);
  L = (kind: string, key: string): string => this.config?.labels?.[kind]?.[key] ?? key;
  currentRun = $derived(this.catalog.find(this.runId));
  step = $derived<StepId>(this.view === 'run' ? (this.stepPick ?? defaultStep(this.currentRun)) : 'source');
  steps = $derived<StepState[]>(stepStates(this.view === 'run' ? this.currentRun : undefined, this.step));

  publish = $state<{ state: 'none' | 'current' | 'changed'; publishedAt?: string } | null>(null);
  publishAsk = $state(false);
  publishBusy = $state(false);
  publishError = $state('');
  async refreshPublish() {
    const id = this.runId;
    if (!id || this.currentRun?.stages?.analysis?.status !== 'done' || this.results.partial) {
      this.publish = null;
      return;
    }
    try {
      const r = await api('GET', `/api/runs/${id}/publish`);
      if (this.runId === id) this.publish = r;
    } catch {
      if (this.runId === id) this.publish = null;
    }
  }
  askPublish() {
    if (this.publish?.state === 'none') this.publishAsk = true;
    else void this.publishNow();
  }
  cancelPublish() {
    this.publishAsk = false;
  }
  async publishNow() {
    const id = this.runId;
    if (!id) return;
    this.publishAsk = false;
    this.publishBusy = true;
    this.publishError = '';
    try {
      await api('POST', `/api/runs/${id}/publish`);
      await this.refreshPublish();
    } catch (e) {
      this.publishError = (e as Error).message;
    } finally {
      this.publishBusy = false;
    }
  }
  async unpublish() {
    const id = this.runId;
    if (!id) return;
    this.publishBusy = true;
    this.publishError = '';
    try {
      await api('DELETE', `/api/runs/${id}/publish`);
      await this.refreshPublish();
    } catch (e) {
      this.publishError = (e as Error).message;
    } finally {
      this.publishBusy = false;
    }
  }

  redoAsk = $state<{ step: StepId; text: string } | null>(null);
  askRedo(id: StepId) {
    const text = redoWarning(id, this.currentRun);
    if (text) this.redoAsk = { step: id, text };
    else this.#redo(id);
  }
  confirmRedo() {
    const ask = this.redoAsk;
    this.redoAsk = null;
    if (ask) this.#redo(ask.step);
  }
  cancelRedo() {
    this.redoAsk = null;
  }
  #redo(id: StepId) {
    const r = this.currentRun;
    if (id === 'source' && r) void this.newRun.transcribe({ runId: r.id, reference: this.reference });
    else if (id === 'speakers')
      void this.assignment.suggest(); // 第 2 步重做只跑講者模型，保留使用者標的
    else if (id === 'units') void this.jobs.units.start({ mode: 'all' });
    else if (id === 'analysis') void this.jobs.analysis.start({ mode: 'restart' });
    else if (id === 'summary') void this.jobs.summary.start({ mode: 'restart' });
  }

  async setStep(id: StepId) {
    this.stepPick = id;
    if (this.view === 'run') await goto(`?step=${id}`, { reset: false });
  }

  startNew(url: string) {
    this.closeRun();
    this.view = 'new';
    if (this.newRun.start(url)) this.reference = '';
  }

  async init() {
    this.catalog.loadRuns();
    await this.loadConfig();
  }
  async loadConfig() {
    try {
      const c = await (await fetch('/api/config')).json();
      this.config = c;
    } catch {}
  }

  localStage(stage: string, status: string, error?: string) {
    this.catalog.localStage(this.runId, stage, status, error);
  }
  applyRun(run: { id: string; stages: unknown }) {
    this.catalog.patch(run.id, run.stages);
  }
  // 分析或政見摘要回到還沒做，表示伺服器已經把它作廢；網頁不自己猜後面哪些步驟作廢
  #stagesChanged(id: string, before: RunSummary['stages'], after: RunSummary['stages']) {
    if (id !== this.runId) return;
    const dropped = (s: 'analysis' | 'summary') =>
      after?.[s]?.status === 'pending' && before?.[s]?.status !== 'pending';
    if (dropped('analysis')) this.#clearResults();
    else if (dropped('summary')) this.results.summary = null;
  }
  #clearResults() {
    this.results.clear();
    this.jobs.analysis.reset();
    this.jobs.summary.reset();
    this.showResults = false;
  }
  get hasAnalysis(): boolean {
    return this.results.labels.size > 0 || this.results.partial || this.analysisStatus() === 'done';
  }
  nextStage = (r: RunSummary | undefined) => STAGES.find((s) => r?.stages?.[s]?.status !== 'done');

  async resume() {
    const r = this.currentRun;
    const stage = this.nextStage(r);
    if (stage === 'transcript' && r) {
      await this.newRun.transcribe({ runId: r.id, reference: this.reference });
    } else if (stage === 'speakers') this.assignment.runSplit();
    else if (stage === 'units') void this.jobs.units.start({ mode: 'changed' });
    else if (stage === 'analysis') void this.jobs.analysis.start({ mode: 'restart' });
    else if (stage === 'summary')
      void this.jobs.summary.start({
        mode: r?.stages?.summary?.status === 'failed' && this.results.summary ? 'continue' : 'restart',
      });
  }

  // 網址不變，頁面不會重新載入，要自己看著轉錄做完
  #transcribing(runId: string) {
    if (this.view === 'run' && this.runId === runId) {
      this.localStage('transcript', 'running');
      this.#clearResults(); // 新的逐字稿做好時伺服器會讓後面的步驟作廢；畫面上的結果現在就不再顯示
      this.assignment.dropTranscript();
      this.showSteps = false;
      this.#watchTranscript(runId);
    }
  }

  closeRun() {
    this.#loadToken++;
    this.view = 'home';
    this.stepPick = null;
    this.redoAsk = null;
    this.publish = null;
    this.publishAsk = false;
    this.publishError = '';
    this.#stopPolls();
    this.runId = null;
    this.showSteps = false;
    this.jobs.transcript.reset();
    this.#clearResults();
  }

  #stopPolls() {
    for (const j of this.#allJobs()) j.stop();
    this.assignment.stop(); // 講者模型的請求在伺服器做完、存進原本那筆；這個頁面不再等它
  }

  async openRun(
    id: string,
    g: SavedRun,
    { watched = false, view = 'run' }: { watched?: boolean; view?: 'run' | 'explore' } = {},
  ) {
    ++this.#loadToken;
    this.#stopPolls();
    const { run, transcript, speakers, analysis } = g;
    this.view = view;
    this.runId = id;
    this.reference = g.reference ?? '';
    this.#clearResults();
    this.jobs.units.reset();
    if (!this.catalog.find(id)) this.catalog.loadRuns();
    this.assignment.load(g);
    if (!transcript) {
      this.source = null;
      this.showSteps = false;
      this.showResults = false;
      if (run.stages.transcript?.status === 'running') this.#watchTranscript(id);
      else this.jobs.transcript.reset();
      return;
    }
    // 轉錄的檔案存好了、步驟還沒標成做完（讀到中間的那一刻），或重新轉錄時舊的逐字稿還在：還在跑就繼續看著它
    if (run.stages.transcript?.status === 'running') this.#watchTranscript(id);
    else this.jobs.transcript.reset();
    this.source = {
      videoId: transcript.videoId ?? run.source.videoId,
      title: transcript.title || run.source.title,
      lang: transcript.lang,
      auto: transcript.auto,
      via: transcript.via,
    };
    this.showSteps = true;
    if (run.stages.analysis?.status === 'running') {
      this.showResults = false;
      void this.jobs.analysis.watch(id);
    } else if (analysis && speakers) {
      this.results.apply(g);
      this.showResults = this.results.labels.size > 0;
      this.jobs.analysis.error =
        run.stages.analysis?.status === 'failed' ? `分析中斷：${run.stages.analysis.error || ''}` : '';
    } else this.showResults = false;
    this.unitsFile = g.units ?? null;
    this.jobs.units.error = run.stages.units?.status === 'failed' ? run.stages.units.error || '' : '';
    if (run.stages.units?.status === 'running') void this.jobs.units.watch(id);
    this.results.summary = g.summary ?? null;
    this.jobs.summary.error = run.stages.summary?.status === 'failed' ? run.stages.summary.error || '' : '';
    if (run.stages.summary?.status === 'running') void this.jobs.summary.watch(id);
    // 轉錄剛做完就接著看「講者與段落」：自動找完候選人之後，使用者還要標換人點，不要直接跳到下一個沒做的步驟
    if (watched && !speakers && run.stages.speakers?.status !== 'running') {
      this.assignment.runSplit({ keepCandidates: true });
      void this.setStep('speakers');
    }
  }

  #watchTranscript(id: string) {
    this.#transcriptToken = this.#loadToken;
    void this.jobs.transcript.watch(id);
  }

  analysisStatus = () => this.currentRun?.stages?.analysis?.status;

  analysisSpeakers = () => this.assignment.analysisSpeakers();

  unitPlan = $derived(
    this.showSteps
      ? unitPlan(
          { cues: this.assignment.cues, who: this.analysisSpeakers() },
          this.unitsFile,
          this.config?.minUnitChars ?? MIN_UNIT_CHARS,
        )
      : EMPTY_PLAN,
  );

  analysisExpected() {
    const ids = new Set(this.cands.map((c) => c.id));
    const units = this.results.groups ? this.results.sentences : this.unitPlan.units;
    return units.filter((s) => ids.has(s.speaker)).length;
  }

  classifier = $derived(classifierOf(this.config, this.currentRun?.source?.kind === 'sample'));
  analyzeInfo = $derived(
    analyzeInfo({
      split: this.assignment.split.state,
      sents: this.assignment.split.state === 'ok' ? this.unitPlan.units : [],
      candIds: new Set(this.cands.map((c) => c.id)),
      contextBefore: this.config?.contextBefore ?? 4,
      exchangeModel: this.config?.exchanges?.model,
      who: this.who,
      classifier: this.classifier,
    }),
  );
  redoExchangesInfo = $derived(redoExchangesInfo(this.results.sentences, this.config?.exchanges?.model));
  speakersInfo = $derived.by(() =>
    speakersInfo({
      cues: this.assignment.cues,
      marks: this.assignment.turnMarks.length,
      turns: this.unitPlan.turns.length,
      model: this.config?.speakers?.model,
    }),
  );
  summaryInfo = $derived(
    summaryInfo({
      sentences: this.results.sentences,
      labels: this.results.viewLabels,
      overrides: this.results.overrides,
      candidates: this.assignment.candidates,
      model: this.config?.speakers?.model,
    }),
  );

  // 有播放器的畫面（講者與段落）會換成自己的；其他畫面就到講者與段落的那一句，由那裡跳影片
  seek: (t: number) => void = (t) => this.openAt(t);
  pendingSeek = $state<number | null>(null);
  openAt(t: number) {
    this.pendingSeek = t;
    void this.setStep('speakers');
  }

  async toUnits() {
    await this.assignment.flushSave();
    await this.setStep('units');
  }

  unitsDone = $derived(this.currentRun?.stages?.units?.status === 'done');

  canSummarize = $derived(
    this.results.labels.size > 0 &&
      !this.results.partial &&
      !this.jobs.analysis.running &&
      !this.jobs.summary.running &&
      this.analysisStatus() === 'done',
  );

  async setResultsTab(tab: ResultsTab) {
    this.resultsTab = tab;
    if (this.view === 'run')
      await goto(`?step=analysis${tab === 'stats' ? '' : `&tab=${tab}`}`, { replace: true, reset: false });
  }
}

export const app = new AppState();
export type { RunSummary };
export { MOD, OTHER, SKIP };
