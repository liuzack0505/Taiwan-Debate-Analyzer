// 網頁的狀態與動作（取代舊網頁的全域物件 S）。函式依舊網頁的同名函式移植，只是改成改狀態、由元件依狀態顯示。
// 伺服器上的工作（轉錄、找候選人、分析）都只在這裡「下指令、讀狀態」：關掉網頁不會停止它們。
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
/** 逐句分類的進度文字（依階段） */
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
  runId = $state<string | null>(null); // 目前這筆分析在 data/<uuid>/ 的編號
  view = $state<'home' | 'new' | 'run' | 'settings' | 'explore'>('home'); // 現在在首頁、新分析頁（/new）、某一筆（/runs/<id>）、設定頁（/settings）還是某一筆的探索頁（/runs/<id>/explore）
  stepPick = $state<StepId | null>(null); // 網址（?step=）或使用者點的步驟；沒有就跟著「第一個還沒做完的步驟」走
  /** 分析紀錄和分區（web/catalog.svelte.ts） */
  catalog = new Catalog({ api, onStages: (id, before, after) => this.#stagesChanged(id, before, after) });

  // 新分析頁的表單和開始轉錄（web/workspace/source/states/new-run.svelte.ts）
  newRun: NewRun = new NewRun({
    api,
    nextGeneration: () => ++this.#loadToken,
    generation: () => this.#loadToken,
    reference: () => this.reference,
    loadRuns: () => this.catalog.loadRuns(),
    started: () => void (this.jobs.transcript.running = true),
    transcribing: (runId) => this.#transcribing(runId),
  });
  reference = $state(''); // 對照逐字稿（新分析頁和存好的一筆的第 1 步都用）

  source = $state<SourceInfo | null>(null);
  showSteps = $state(false); // 有逐字稿才顯示步驟 2–4
  // 講者與段落（web/workspace/speakers/states/assignment.svelte.ts）：逐字稿、候選人、換人點、段落、找候選人和講者模型、講者的存檔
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

  // 分析的結果（web/workspace/analysis/states/results.svelte.ts）：單位、標記、使用者的修正、連線、討論點、政見摘要
  results = new Results({ api, runId: () => this.runId, candidates: () => this.assignment.candidates });
  /** 第 4 步結果的分頁（網址的 ?tab=） */
  resultsTab = $state<ResultsTab>('stats');
  /** 這份分析給共用元件看的樣子（web/shared/utils/analysis-view.ts）：每一項都是讀的時候才取值，跟著狀態變 */
  analysis: AnalysisView = liveView(this);
  showResults = $state(false);
  filter = $state({ cand: 'all', fn: 'all', low: false });

  // 切分單位（第 3 步）：存好的結果（units.json）、進行中、進度、錯誤
  unitsFile = $state<UnitsFile | null>(null);

  // ---------- 伺服器上的步驟工作（轉錄、切分單位、逐句分類、政見摘要） ----------
  // 每一步一個 StepJob：開始、取消、每秒輪詢進度、做完套用結果（step-job.svelte.ts）。元件只讀 running / progressText / error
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
        if (b.mode === 'restart') this.#clearResults(); // 重跑：舊的分類不要了（伺服器已經刪掉），畫面也清掉
        if (b.mode === 'exchanges') this.results.dropExchanges(); // 伺服器已經拿掉舊的回應結果：畫面也不再顯示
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
        await this.results.flushOverrides(); // 摘要要用最新的類別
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
  /** 正在跑的步驟（名稱，例如「切分單位」），沒有就是 null；講者模型的建議也算「講者與段落」在跑 */
  busy = $derived.by(() => this.busyExcept(null));
  busyExcept(stage: 'speakers' | null): string | null {
    const job = this.#allJobs().find((j) => j.running);
    if (job) return STEP_LABEL[job.stage === 'transcript' ? 'source' : job.stage];
    if (stage !== 'speakers' && (this.assignment.split.state === 'running' || this.assignment.suggesting))
      return STEP_LABEL.speakers;
    return null;
  }
  /** 可以只重做回應：有分析的單位、分類都做完了、沒有工作在跑 */
  canRedoExchanges = $derived(
    this.results.sentences.length > 0 &&
      this.results.labelsComplete &&
      !this.jobs.analysis.running &&
      !this.jobs.summary.running,
  );

  #loadToken = 0; // 每次打開／載入別筆就加一：舊的回應不再改畫面

  // ---------- 共用 ----------

  cands = $derived(labeled(this.assignment.candidates));
  who = (id: string) => whoOf(this.assignment.candidates, id);
  L = (kind: string, key: string): string => this.config?.labels?.[kind]?.[key] ?? key;
  currentRun = $derived(this.catalog.find(this.runId));
  // 現在看哪一步：新分析頁一定是第 1 步；一筆分析依網址或使用者點的，沒有就看第一個還沒做完的
  step = $derived<StepId>(this.view === 'run' ? (this.stepPick ?? defaultStep(this.currentRun)) : 'source');
  steps = $derived<StepState[]>(stepStates(this.view === 'run' ? this.currentRun : undefined, this.step));

  // 發佈到公開網站（examples 資料夾）：分析做完才有；狀態由伺服器算（沒發佈／最新／發佈後有改動）
  publish = $state<{ state: 'none' | 'current' | 'changed'; publishedAt?: string } | null>(null);
  publishAsk = $state(false); // 第一次發佈前的確認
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

  // 步驟列的「重做」：要先問的（見 redoWarning）先出確認列，確認後才開始；不用問的直接做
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

  // 換步驟：記在網址的 ?step=（重新載入還是同一步），不離開這筆
  async setStep(id: StepId) {
    this.stepPick = id;
    if (this.view === 'run') await goto(`?step=${id}`, { reset: false });
  }

  // 新分析頁（/new?url=）：不建立紀錄，打開時自己開始找候選人
  startNew(url: string) {
    this.closeRun();
    this.view = 'new';
    if (this.newRun.start(url)) this.reference = '';
  }

  async init() {
    this.catalog.loadRuns();
    await this.loadConfig();
  }
  // 設定頁存了之後也重讀一次（信心門檻、前文句數、短句字數都跟著設定）
  async loadConfig() {
    try {
      const c = await (await fetch('/api/config')).json();
      this.config = c;
    } catch {}
  }

  // 目前這筆的某一步剛剛開始／失敗：先在畫面上反映（之後 loadRuns 會用伺服器上的為準）
  localStage(stage: string, status: string, error?: string) {
    this.catalog.localStage(this.runId, stage, status, error);
  }
  /** 伺服器回了這一筆（開始一步、存講者、重新建議…）：步驟狀態以它為準 */
  applyRun(run: { id: string; stages: unknown }) {
    this.catalog.patch(run.id, run.stages);
  }
  // 伺服器說目前這筆的步驟狀態變了：分析回到還沒做，表示伺服器已經把它作廢（結果檔刪了），畫面上的結果也清掉；
  // 政見摘要回到還沒做也一樣。網頁不自己猜後面哪些步驟作廢
  #stagesChanged(id: string, before: RunSummary['stages'], after: RunSummary['stages']) {
    if (id !== this.runId) return;
    const dropped = (s: 'analysis' | 'summary') =>
      after?.[s]?.status === 'pending' && before?.[s]?.status !== 'pending';
    if (dropped('analysis')) this.#clearResults();
    else if (dropped('summary')) this.results.summary = null;
  }
  // 分析和政見摘要的結果、它們的工作狀態，和「顯示結果」都清掉
  #clearResults() {
    this.results.clear();
    this.jobs.analysis.reset();
    this.jobs.summary.reset();
    this.showResults = false;
  }
  /** 這筆有分析（有標記、部分結果，或伺服器說做完了）：改講者會讓它作廢，要先問 */
  get hasAnalysis(): boolean {
    return this.results.labels.size > 0 || this.results.partial || this.analysisStatus() === 'done';
  }
  // 目前這筆還沒做完的下一步：失敗或沒做的步驟可以從那一步繼續（前面做完的不會重做）
  nextStage = (r: RunSummary | undefined) => STAGES.find((s) => r?.stages?.[s]?.status !== 'done');

  async resume() {
    const r = this.currentRun;
    const stage = this.nextStage(r);
    if (stage === 'transcript' && r) {
      await this.newRun.transcribe({ runId: r.id, reference: this.reference }); // 網址和候選人用紀錄裡存的；對照逐字稿用欄位現在的內容
    } else if (stage === 'speakers') this.assignment.runSplit();
    else if (stage === 'units') void this.jobs.units.start({ mode: 'changed' });
    else if (stage === 'analysis') void this.jobs.analysis.start({ mode: 'restart' });
    else if (stage === 'summary')
      void this.jobs.summary.start({
        mode: r?.stages?.summary?.status === 'failed' && this.results.summary ? 'continue' : 'restart',
      });
  }

  // ---------- 步驟 1：來源 ----------

  // 重做這一步（這筆已經開著）：網址不變，頁面不會重新載入，要自己看著轉錄做完；做完會接著找候選人和建議的換人點。
  // 後面的步驟在伺服器上做完新的逐字稿時才作廢（之後讀清單時跟著伺服器）
  #transcribing(runId: string) {
    if (this.view === 'run' && this.runId === runId) {
      this.localStage('transcript', 'running');
      this.#clearResults(); // 新的逐字稿做好時伺服器會讓後面的步驟作廢；畫面上的結果現在就不再顯示
      this.assignment.dropTranscript(); // 新的逐字稿還沒好：舊的逐字稿和換人點清掉（候選人和對照逐字稿留著，轉錄進行中只是不能改）
      this.showSteps = false;
      this.#watchTranscript(runId);
    }
  }

  // ---------- 打開一筆（/runs/<id>） ----------

  // 回到首頁：不顯示任何一筆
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

  // 重新打開一筆存好的分析：從磁碟還原畫面，完全不呼叫模型、不連網
  // view：在步驟頁打開（'run'），或在全螢幕的探索頁打開（'explore'）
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
      // 逐字稿還沒好：轉錄在跑就顯示進度並輪詢；沒在跑就讓使用者按「從這一步繼續」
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
      void this.jobs.analysis.watch(id); // 伺服器還在跑：顯示即時進度
    } else if (analysis && speakers) {
      this.results.apply(g);
      this.showResults = this.results.labels.size > 0;
      this.jobs.analysis.error =
        run.stages.analysis?.status === 'failed' ? `分析中斷：${run.stages.analysis.error || ''}` : '';
    } else this.showResults = false;
    // 切分單位：存好的結果；伺服器還在做就顯示進度並輪詢
    this.unitsFile = g.units ?? null;
    this.jobs.units.error = run.stages.units?.status === 'failed' ? run.stages.units.error || '' : '';
    if (run.stages.units?.status === 'running') void this.jobs.units.watch(id);
    // 政見摘要：存好的結果照常顯示；伺服器還在做就顯示進度並輪詢
    this.results.summary = g.summary ?? null;
    this.jobs.summary.error = run.stages.summary?.status === 'failed' ? run.stages.summary.error || '' : '';
    if (run.stages.summary?.status === 'running') void this.jobs.summary.watch(id);
    // 這個網頁看著轉錄做完：接著找候選人（和以前載入完逐字稿一樣）
    // 轉錄剛做完就接著看「講者與段落」：自動找完候選人之後，使用者還要標換人點，不要直接跳到下一個沒做的步驟
    if (watched && !speakers && run.stages.speakers?.status !== 'running') {
      this.assignment.runSplit({ keepCandidates: true });
      void this.setStep('speakers');
    }
  }

  // 輪詢轉錄的進度（只讀記憶體）；做完就重新打開這筆
  // 看著這筆的轉錄做完（記下這次載入：換了一筆就不再動畫面）
  #watchTranscript(id: string) {
    this.#transcriptToken = this.#loadToken;
    void this.jobs.transcript.watch(id);
  }

  analysisStatus = () => this.currentRun?.stages?.analysis?.status;

  // ---------- 步驟 3：分析 ----------

  // 分析用的講者：略過的 cue 一律當成 'trimmed'，不是候選人，所以不會被送去分類
  analysisSpeakers = () => this.assignment.analysisSpeakers();

  // 這一筆現在的單位（rule/units.ts 的 unitPlan）：要切的輪次、每一輪對上的單位、分組。講者改了之後，改到的輪次就沒有單位
  // 短句併入鄰句的字數：切好的單位用切的時候存的值，還沒切就用設定頁現在的值
  unitPlan = $derived(
    this.showSteps
      ? unitPlan(
          { cues: this.assignment.cues, who: this.analysisSpeakers() },
          this.unitsFile,
          this.config?.minUnitChars ?? MIN_UNIT_CHARS,
        )
      : EMPTY_PLAN,
  );

  /** 這份分析預期分類幾個單位：有存好的分析就是它的單位，還沒有就是切分單位這一步的單位 */
  analysisExpected() {
    const ids = new Set(this.cands.map((c) => c.id));
    const units = this.results.groups ? this.results.sentences : this.unitPlan.units;
    return units.filter((s) => ids.has(s.speaker)).length;
  }

  // 每一步卡片上的說明（web/step-info.ts）。花費前面都放它對應的按鈕名稱（開始分析／重新分析…），由畫面加
  analyzeInfo = $derived(
    analyzeInfo({
      split: this.assignment.split.state,
      sents: this.assignment.split.state === 'ok' ? this.unitPlan.units : [], // 「開始分析」「重新分析」會分類的單位（切分單位這一步的）
      candIds: new Set(this.cands.map((c) => c.id)),
      contextBefore: this.config?.contextBefore ?? 4,
      exchangeModel: this.config?.exchanges?.model,
      who: this.who,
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

  // 結果裡的時間按鈕：跳到影片該處（由有播放器的講者步驟設定）
  // 影片時間：有播放器的畫面（講者與段落）會換成自己的；其他畫面（分析結果）就到講者與段落的那一句，由那裡跳影片
  seek: (t: number) => void = (t) => this.openAt(t);
  pendingSeek = $state<number | null>(null);
  openAt(t: number) {
    this.pendingSeek = t;
    void this.setStep('speakers');
  }

  // 「講者與段落」畫面下面的「下一步」：存好講者，到「切分單位」
  async toUnits() {
    await this.assignment.flushSave();
    await this.setStep('units');
  }

  // ---------- 切分單位 ----------

  unitsDone = $derived(this.currentRun?.stages?.units?.status === 'done');

  // ---------- 政見摘要 ----------

  // 分析完成（不是部分結果、沒有在跑）才能做摘要
  canSummarize = $derived(
    this.results.labels.size > 0 &&
      !this.results.partial &&
      !this.jobs.analysis.running &&
      !this.jobs.summary.running &&
      this.analysisStatus() === 'done',
  );

  // ---------- 步驟 4：結果 ----------

  // 換結果的分頁：記在網址的 ?tab=（重新載入還是同一個分頁）
  async setResultsTab(tab: ResultsTab) {
    this.resultsTab = tab;
    if (this.view === 'run')
      await goto(`?step=analysis${tab === 'stats' ? '' : `&tab=${tab}`}`, { replace: true, reset: false });
  }
}

export const app = new AppState();
export type { RunSummary };
export { MOD, OTHER, SKIP };
