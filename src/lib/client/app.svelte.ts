// 網頁的狀態與動作（取代舊網頁的全域物件 S）。函式依舊網頁的同名函式移植，只是改成改狀態、由元件依狀態顯示。
// 伺服器上的工作（轉錄、找候選人、分析）都只在這裡「下指令、讀狀態」：關掉網頁不會停止它們。
import { goto } from '$app/navigation';
import { SvelteMap } from 'svelte/reactivity';
import {
  applyCorrections,
  buildSentences,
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
} from '../shared/segment.ts';
import { fillNumbers, moveCandidate, nextNumber } from '../shared/candidates.ts';
import { effFollowUp, effJudgment, effParent, trimEdit, trimJudgment, trimPointTitle, withEdits, type JudgmentValue, type LabelEdit } from '../shared/label-edits.ts';
import { effPoints, exchangeView, pointChains, pointsOf, sameSections, type Section } from '../shared/exchanges.ts';
import { splitTurns, unitsOf, type UnitsFile } from '../shared/units.ts';
import { capInputs, policyInputs, staleCandidates } from '../shared/policy.ts';
import { classifyEstimate, formatEstimate, linkEstimate, replyJevEstimate, summaryEstimate, turnModelEstimate } from '../shared/estimates.ts';
import type { Candidate, Cue, Label, Mark, Point, Progress, Run, Segment, Sentence, SummaryFile } from '../shared/types.ts';
import { unitCard } from '../shared/explore.ts';
import type { ExploreSource } from './explore-source.ts';
import { defaultStep, redoWarning, type ResultsTab, type StepId, stepStates, type StepState } from './util.ts';
import { api, labeled, whoOf } from './util.ts';

type Split = { state: 'idle' | 'running' | 'ok' | 'error'; error: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RunSummary = { id: string; createdAt?: string; source?: any; candidates?: string[]; stages?: any; published?: boolean; unreadable?: boolean; error?: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FullRun = { run: Run; transcript: any; speakers: any; units?: any; analysis: any; summary: any; reference?: string | null };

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
  runs = $state<RunSummary[]>([]); // 伺服器上所有分析的摘要（分析紀錄清單）
  openError = $state(''); // 打不開這筆的原因（找不到、編號不對）

  // 來源表單
  tab = $state<'src' | 'sample'>('src');
  url = $state('');
  reference = $state('');
  newTitle = $state<string | null>(null); // 新分析頁讀到的影片標題（開始轉錄後到分析頁載入前也要留著）
  pre = $state<{ url: string; rows: { name: string; number: number | string }[]; moderator: string } | null>(null);
  loadStatus = $state('');
  loadError = $state(false);
  finding = $state(false);
  loading = $state(false);
  transcribing = $state<{ runId: string; progress: Progress | null } | null>(null); // 這個網頁正在看的轉錄

  // 講者
  candidates = $state<Candidate[]>([]);
  moderator = $state<string | null>(null);
  segments = $state<Segment[]>([]);
  turnMarks = $state<Mark[]>([]); // 使用者標的換人點（不是 Jev 的標點 marks）
  warning = $state<string | null>(null);
  source = $state<SourceInfo | null>(null);
  rawCues = $state<Cue[]>([]); // 存好的原始逐字稿；cues 是套用人名校正與略過標記的版本
  cues = $state<Cue[]>([]);
  speakers = $state<string[]>([]);
  corrections = $state<{ from: string; to: string; count?: number }[]>([]);
  split = $state<Split>({ state: 'idle', error: '' });
  splitText = $state(''); // 找候選人進行中的文字（等了幾秒）
  fixedSpeakers = $state<string[] | null>(null); // 範例資料自帶的講者（不能改）
  saveStatus = $state('');
  saveError = $state(false);
  editConfirm = $state(false); // 「改動講者會讓已完成的分析作廢」的確認列
  showSteps = $state(false); // 有逐字稿才顯示步驟 2–4

  // 分析
  sentences = $state<Sentence[]>([]);
  groups = $state<number[] | null>(null); // 這份分析每個單位開頭的 cue 編號（還沒有分析是 null）
  analysisMinChars = $state<number | null>(null); // 這份分析用的「短句併入鄰句的字數」（存在 analysis.json 的 settings）
  sections = $state<Section[] | null>(null); // 使用者給每一輪發言分的段落；沒分類的地方不存（分析時當成申論）
  labels = new SvelteMap<string, Label>();
  overrides = new SvelteMap<string, string>();
  edits = new SvelteMap<string, LabelEdit>(); // 使用者改的細節，模型原本的判斷在 labels、replies、judgments、followUps
  // 改過細節之後的標記：統計、攻擊面板、摘要、下載都用這個
  viewLabels = $derived(withEdits(this.labels, this.edits));
  // 第 4 版：主持人和媒體單位的作用（提問、程序、背景）、每個候選人的單位回應哪一個單位（null 是沒有）、
  // 問題對每位候選人的判斷（鍵是「問題:候選人」）、追問的反應
  hostActs = new SvelteMap<string, { act: string; confidence?: number }>();
  replies = new SvelteMap<string, string | null>();
  judgments = new SvelteMap<string, JudgmentValue & { confidence?: number }>();
  followUps = new SvelteMap<string, { kind: string; confidence?: number }>();
  /** 有沒有分析過提問與交叉詰問（第 4 版以前的分析沒有） */
  hasExchanges = $derived(this.replies.size > 0);
  /** 這份分析回應那幾個階段用的段落（analysis.json 的 sections） */
  analysisSections = $state<Section[] | null>(null);
  parentOf = (id: string) => effParent(id, this.replies, this.edits);
  judgmentOf = (key: string) => effJudgment(key, this.judgments, this.edits);
  followUpOf = (id: string) => effFollowUp(id, this.followUps, this.edits);
  // 回合和連結的種類（回答、追問、反駁）：用改過之後的上層、言語行為、類別和段落算，使用者一改就跟著變
  exchanges = $derived(
    exchangeView(this.sentences, this.sections, {
      speechActOf: (id) => this.viewLabels.get(id)?.speechAct,
      hostActOf: (id) => this.hostActs.get(id)?.act,
      isAttack: (id) => this.eff(id) === 'attack',
      parentOf: this.parentOf,
    })
  );
  linkKind = (child: string, parent: string) => this.exchanges.linkKind(child, parent);
  kindOf = (id: string) => this.exchanges.kindOf(id);
  // 討論點：模型整理的（null 是這份分析沒有整理過），和使用者改過之後的（單位依時間；單位都移走的討論點還在，第 4 步要能復原）
  points = $state<Point[] | null>(null);
  viewPoints = $derived(effPoints(this.points ?? [], this.edits, this.sentences));
  /** 每個討論點當成一條鏈（有標題；上層在同一個討論點才連） */
  pointChains = $derived(pointChains(this.viewPoints, this.parentOf));
  /** 單位 → 它在哪些討論點：改過之後的，和模型的 */
  unitPoints = $derived(pointsOf(this.viewPoints));
  modelUnitPoints = $derived(pointsOf(this.points ?? []));
  /** 第 4 步結果的分頁（網址的 ?tab=） */
  resultsTab = $state<ResultsTab>('stats');
  /** 有判斷的「問題:候選人」（模型的，加上使用者自己判斷的） */
  judgmentKeys = $derived([...new Set([...this.judgments.keys(), ...[...this.edits.keys()].filter((k) => k.includes(':'))])]);
  // 探索頁要的資料和修正（探索頁只讀這個物件，公開網站給它另一份唯讀的）。每一項都是讀的時候才取值，跟著狀態變
  exploreSource: ExploreSource = ((a: AppState): ExploreSource => ({
    get sentences() { return a.sentences; },
    get sections() { return a.sections; },
    get cands() { return a.cands; },
    who: (id) => a.who(id),
    L: (kind, key) => a.L(kind, key),
    eff: (id) => a.eff(id),
    get viewLabels() { return a.viewLabels; },
    parentOf: (id) => a.parentOf(id),
    get judgmentKeys() { return a.judgmentKeys; },
    judgmentOf: (key) => a.judgmentOf(key),
    followUpOf: (id) => a.followUpOf(id),
    linkKind: (child, parent) => a.linkKind(child, parent),
    isQuestion: (id) => a.exchanges.isQ(id),
    get hasExchanges() { return a.hasExchanges; },
    get points() { return a.points ? a.pointChains.filter((c) => c.ids.length >= 2) : null; },
    get summary() { return a.summary; },
    get videoId() { return a.source?.videoId ?? ''; },
    card: (id) => unitCard(id, { labels: a.labels, overrides: a.overrides, edits: a.edits }),
  }))(this);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meta = $state<any>(null);
  stale = $state(false);
  partial = $state(false); // 只有部分結果（取消、失敗或被中斷）
  analyzing = $state(false); // 伺服器上這筆的分析正在跑
  analysisProgress = $state<{ done: number; total: number; text: string } | null>(null);
  analyzeError = $state('');
  showResults = $state(false);
  activeCand = $state<string | null>(null);
  filter = $state({ cand: 'all', fn: 'all', low: false });

  // 政見摘要（第五個步驟）：使用者按了才做，由伺服器背景工作；網頁只下指令、讀進度和結果
  summary = $state<SummaryFile | null>(null);
  summaryRunning = $state(false);
  // 切分單位（第 3 步）：存好的結果（units.json）、進行中、進度、錯誤
  unitsFile = $state<UnitsFile | null>(null);
  unitsRunning = $state(false);
  unitsProgress = $state<{ done: number; total: number } | null>(null);
  unitsError = $state('');
  #unitsPoll: ReturnType<typeof setInterval> | null = null;
  summaryProgress = $state<{ done: number; total: number } | null>(null);
  summaryError = $state('');
  // 現在會送出的句子和做摘要時不一樣的候選人（手動改了類別）：摘要可能過時
  summaryStale = $derived(staleCandidates(this.summary, policyInputs({ sentences: this.sentences, labels: this.viewLabels, overrides: this.overrides, candidates: this.candidates })));
  #summaryPoll: ReturnType<typeof setInterval> | null = null;
  /** 每個候選人的單位都有分類了（取消在回應的階段時也是） */
  labelsComplete = $derived(this.labels.size > 0 && this.sentences.filter((s) => this.cands.some((c) => c.id === s.speaker)).every((s) => this.labels.has(s.id)));
  /** 可以只重做回應：有分析的單位、分類都做完了、沒有工作在跑 */
  canRedoReplies = $derived(this.sentences.length > 0 && this.labelsComplete && !this.analyzing && !this.summaryRunning);
  /** 段落在回應分析之後改過了：回應連結、回答判斷和追問還是用舊的段落做的（舊的結果照樣顯示，標成過時） */
  repliesStale = $derived(this.sentences.length > 0 && this.labelsComplete && !this.partial && !this.analyzing && !sameSections(this.analysisSections, this.sections));

  #loadToken = 0; // 每次打開／載入別筆就加一：舊的回應不再改畫面
  #splitTimer: ReturnType<typeof setInterval> | null = null;
  #assignTimer: ReturnType<typeof setTimeout> | null = null;
  #saveSeq = 0;
  #pendingSave: { runId: string; body: unknown } | null = null;
  #pendingEdit: (() => void) | null = null;
  #analysisPoll: ReturnType<typeof setInterval> | null = null;
  #transcriptPoll: ReturnType<typeof setTimeout> | null = null;
  #overrideTimer: ReturnType<typeof setTimeout> | null = null;
  #pendingOverrides: { runId: string; body: unknown } | null = null;

  // ---------- 共用 ----------

  cands = $derived(labeled(this.candidates));
  who = (id: string) => whoOf(this.candidates, id);
  L = (kind: string, key: string): string => this.config?.labels?.[kind]?.[key] ?? key;
  eff = (id: string) => this.overrides.get(id) ?? this.labels.get(id)?.function;
  currentRun = $derived(this.runs.find((x) => x.id === this.runId));
  // 現在看哪一步：新分析頁一定是第 1 步；一筆分析依網址或使用者點的，沒有就看第一個還沒做完的
  step = $derived<StepId>(this.view === 'run' ? (this.stepPick ?? defaultStep(this.currentRun)) : 'source');
  steps = $derived<StepState[]>(stepStates(this.view === 'run' ? this.currentRun : undefined, this.step));
  #newUrl = '';

  // 發佈到公開網站（examples 資料夾）：分析做完才有；狀態由伺服器算（沒發佈／最新／發佈後有改動）
  publish = $state<{ state: 'none' | 'current' | 'changed'; publishedAt?: string } | null>(null);
  publishAsk = $state(false); // 第一次發佈前的確認
  publishBusy = $state(false);
  publishError = $state('');
  overridesSaved = $state(0); // 手動改的類別存好了幾次：發佈的狀態要重新問
  async refreshPublish() {
    const id = this.runId;
    if (!id || this.currentRun?.stages?.analysis?.status !== 'done' || this.partial) {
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
    if (id === 'source' && r) void this.transcribe({ runId: r.id, reference: this.reference });
    else if (id === 'speakers') void this.#suggestNow(); // 第 2 步重做只跑講者模型，保留使用者標的
    else if (id === 'units') void this.startUnits('all');
    else if (id === 'analysis') void this.startAnalysis('restart');
    else if (id === 'summary') void this.startSummary('restart');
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
    this.tab = 'src';
    if (this.#newUrl === url && (this.finding || this.pre)) return; // 開發時 effect 會跑兩次：同一個網址不重複找
    this.#newUrl = url;
    this.newTitle = null;
    this.reference = '';
    this.setUrl(url);
    this.pre = { url, rows: [], moderator: '' }; // 候選人的編輯區一開始就在（空的），找到了就換成找到的；找不到使用者也能自己加
    void this.findCandidates();
  }

  async init() {
    this.loadRuns();
    await this.loadConfig();
  }
  // 設定頁存了之後也重讀一次（信心門檻、前文句數、短句字數都跟著設定）
  async loadConfig() {
    try {
      const c = await (await fetch('/api/config')).json();
      this.config = c;
    } catch {}
  }

  // ---------- 分析紀錄 ----------

  // 刪除一次分析（伺服器會停掉進行中的步驟、取消發佈）；成功就從清單拿掉，失敗丟出錯誤讓分析卡片顯示
  async deleteRun(id: string) {
    await api('DELETE', `/api/runs/${id}`);
    this.runs = this.runs.filter((r) => r.id !== id);
  }
  async loadRuns() {
    try {
      this.runs = (await api('GET', '/api/runs')).runs;
    } catch {}
  }
  // 目前這筆的某一步剛剛開始／失敗：先在畫面上反映（之後 loadRuns 會用伺服器上的為準）
  localStage(stage: string, status: string, error?: string) {
    const r = this.runs.find((x) => x.id === this.runId);
    if (r?.stages) r.stages[stage] = { ...r.stages[stage], status, error: status === 'failed' ? error : undefined };
  }
  // 重做某一步（或改了它的內容）會讓後面的步驟作廢：伺服器已經清掉了，畫面也要馬上清掉，不能還留著舊的結果
  #forgetAfter(step: 'transcript' | 'speakers' | 'units' | 'analysis') {
    const order = ['transcript', 'speakers', 'units', 'analysis', 'summary'];
    for (const s of order.slice(order.indexOf(step) + 1)) this.localStage(s, 'pending');
    if (step !== 'analysis') {
      this.resetAnalysis();
      this.showResults = false;
      this.analyzeError = '';
    }
    this.summary = null;
    this.summaryError = '';
  }
  // 目前這筆還沒做完的下一步：失敗或沒做的步驟可以從那一步繼續（前面做完的不會重做）
  nextStage = (r: RunSummary | undefined) => (['transcript', 'speakers', 'units', 'analysis', 'summary'] as const).find((s) => r?.stages?.[s]?.status !== 'done');

  async resume() {
    const r = this.currentRun;
    const stage = this.nextStage(r);
    if (stage === 'transcript' && r) {
      this.tab = 'src';
      await this.transcribe({ runId: r.id, reference: this.reference }); // 網址和候選人用紀錄裡存的；對照逐字稿用欄位現在的內容
    } else if (stage === 'speakers') this.runSplit();
    else if (stage === 'units') this.startUnits();
    else if (stage === 'analysis') this.startAnalysis('restart');
    else if (stage === 'summary') this.startSummary(r?.stages?.summary?.status === 'failed' && this.summary ? 'continue' : 'restart');
  }

  // ---------- 步驟 1：來源 ----------

  setTab(tab: 'src' | 'sample') {
    this.tab = tab;
    this.loadStatus = '';
    this.loadError = false;
  }
  setUrl(url: string) {
    this.url = url;
    // 換了網址：之前找到的候選人不算數，要重新找
    if (this.pre && this.pre.url !== url.trim()) {
      this.pre = null;
      this.newTitle = null;
      this.loadStatus = '';
    }
  }
  #status(text: string, error = false) {
    this.loadStatus = text;
    this.loadError = error;
  }

  async findCandidates() {
    const url = this.url.trim();
    if (!url) return this.#status('請先貼上 YouTube 影片網址', true);
    const token = ++this.#loadToken;
    this.finding = true;
    this.#status('正在讀影片的標題和說明，找出候選人…');
    try {
      const r = await api('POST', '/api/candidates', { url });
      if (token !== this.#loadToken) return; // 已經改做別的事：這次的結果不顯示（伺服器照樣做完）
      this.newTitle = r.title ?? null;
      this.pre = { url, rows: fillNumbers(r.candidates.map((c: Candidate) => ({ name: c.name, number: c.number ?? null }))), moderator: r.moderator ?? '' };
      this.#status(r.warning || `找到 ${r.candidates.length} 位候選人${r.moderator ? '和主持人' : ''}，請確認後按「開始轉錄」。`);
    } catch (e) {
      if (token === this.#loadToken) {
        this.pre ??= { url, rows: [], moderator: '' }; // 找候選人失敗：空的名單加上原因，使用者可以自己加或直接開始
        this.#status((e as Error).message, true);
      }
    } finally {
      if (token === this.#loadToken) this.finding = false;
    }
  }

  // 確認候選人清單 → 送出的格式（名字去空白、空的丟掉、號次沒填就是 null）
  preCandidates() {
    return (this.pre?.rows ?? []).map((r) => ({ name: String(r.name).trim(), number: r.number === '' || r.number == null ? null : Number(r.number) })).filter((r) => r.name);
  }

  async load() {
    if (this.tab === 'sample') return this.loadSample();
    const url = this.url.trim();
    if (!url) return this.#status('請先貼上 YouTube 影片網址', true);
    if (!this.pre) return this.#status('請先按「找候選人」，確認候選人之後再開始轉錄', true);
    await this.transcribe({ url, reference: this.reference, candidates: this.preCandidates(), moderator: (this.pre.moderator || '').trim() });
  }

  // 開始轉錄：伺服器馬上回傳這筆的編號，轉錄在伺服器背景做；網頁換到這筆的網址，輪詢進度
  async transcribe(body: Record<string, unknown>) {
    this.loading = true;
    this.#status('準備中…');
    try {
      const r = await api('POST', '/api/transcript', body);
      this.pre = null;
      this.#status('');
      this.transcribing = { runId: r.runId, progress: null };
      await this.loadRuns();
      // 重做這一步（這筆已經開著）：網址不變，頁面不會重新載入，要自己看著轉錄做完；做完會接著找候選人和建議的換人點
      if (this.view === 'run' && this.runId === r.runId) {
        this.localStage('transcript', 'running');
        this.#forgetAfter('transcript');
        this.rawCues = this.cues = []; // 新的逐字稿還沒好：舊的逐字稿和換人點清掉（候選人和對照逐字稿留著，轉錄進行中只是不能改）
        this.turnMarks = [];
        this.segments = [];
        this.speakers = [];
        this.corrections = [];
        this.warning = null;
        this.split = { state: 'idle', error: '' };
        this.showSteps = false;
        if (this.#transcriptPoll) clearTimeout(this.#transcriptPoll);
        this.#watchTranscript(r.runId, this.#loadToken);
      }
      await goto(`/runs/${r.runId}`);
    } catch (e) {
      this.#status((e as Error).message, true);
    } finally {
      this.loading = false;
    }
  }

  async loadSample() {
    this.loading = true;
    try {
      const r = await (await fetch('/sample.json')).json();
      // 範例資料自帶候選人和講者（c1、c2… 對應候選人清單的第 1、2… 位），不需要金鑰
      const candidates = r.candidates.map((c: Candidate, i: number) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
      const id = (await api('POST', '/api/runs', { source: { kind: 'sample', title: r.title } })).run.id;
      await api('PUT', `/api/runs/${id}/transcript`, { title: r.title, cues: r.cues });
      if (r.speakers) await api('PUT', `/api/runs/${id}/speakers`, { candidates, speakers: r.speakers });
      this.#status(`讀到 ${r.cues.length} 段字幕`);
      await this.loadRuns();
      await goto(`/runs/${id}`);
    } catch (e) {
      this.#status((e as Error).message, true);
    } finally {
      this.loading = false;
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
    this.openError = '';
    this.showSteps = false;
    this.showResults = false;
    this.transcribing = null;
    this.resetAnalysis();
  }

  #stopPolls() {
    if (this.#splitTimer) clearInterval(this.#splitTimer);
    if (this.#transcriptPoll) clearTimeout(this.#transcriptPoll);
    this.#transcriptPoll = null;
    this.stopAnalysisPoll();
    this.stopSummaryPoll();
    this.stopUnitsPoll();
  }

  // 重新打開一筆存好的分析：從磁碟還原畫面，完全不呼叫模型、不連網
  // view：在步驟頁打開（'run'），或在全螢幕的探索頁打開（'explore'）
  async openRun(id: string, g: FullRun, { watched = false, view = 'run' }: { watched?: boolean; view?: 'run' | 'explore' } = {}) {
    const token = ++this.#loadToken;
    this.#stopPolls();
    const { run, transcript, speakers, analysis } = g;
    this.view = view;
    this.runId = id;
    this.openError = '';
    this.reference = g.reference ?? '';
    this.resetAnalysis();
    this.analyzeError = '';
    this.saveStatus = '';
    this.editConfirm = false;
    if (!this.runs.some((r) => r.id === id)) this.loadRuns();
    if (!transcript) {
      // 逐字稿還沒好：轉錄在跑就顯示進度並輪詢；沒在跑就讓使用者按「從這一步繼續」
      this.rawCues = this.cues = [];
      this.candidates = (run.candidates ?? []).map((c: Candidate) => ({ id: c.id, number: c.number ?? null, name: c.name })); // 轉錄進行中，第 1 步的候選人卡片還在（不能改）
      this.moderator = run.moderator ?? null;
      this.speakers = [];
      this.showSteps = false;
      this.showResults = false;
      if (run.stages.transcript?.status === 'running') this.#watchTranscript(id, token);
      else if (this.transcribing?.runId === id) this.transcribing = null;
      return;
    }
    if (this.transcribing?.runId === id) this.transcribing = null;
    this.source = { videoId: transcript.videoId ?? run.source.videoId, title: transcript.title || run.source.title, lang: transcript.lang, auto: transcript.auto, via: transcript.via };
    this.rawCues = transcript.cues;
    this.cues = transcript.cues;
    this.fixedSpeakers = run.source.kind === 'sample' && speakers ? speakers.speakers : null;
    if (speakers) {
      this.candidates = speakers.candidates.map((c: Candidate) => ({ id: c.id, number: c.number ?? null, name: c.name }));
      this.moderator = speakers.moderator ?? null;
      this.segments = speakers.segments || [];
      this.speakers = speakers.speakers;
      this.corrections = speakers.corrections || [];
      this.turnMarks = this.fixedSpeakers ? [] : speakers.marks;
      this.sections = speakers.sections ?? null;
      this.warning = null;
      this.cues = markTrimmed(applyCorrections(this.rawCues, this.corrections), this.segments);
      this.split = { state: 'ok', error: '' };
    } else {
      this.candidates = [];
      this.turnMarks = [];
      this.sections = null;
      this.warning = null;
      this.moderator = null;
      this.segments = [];
      this.speakers = new Array(this.cues.length).fill(MOD);
      this.corrections = [];
      this.split = { state: 'idle', error: '' };
    }
    this.showSteps = true;
    if (run.stages.analysis?.status === 'running') {
      this.showResults = false;
      this.syncAnalysis(id); // 伺服器還在跑：顯示即時進度
    } else if (analysis && speakers) {
      this.applyAnalysis(analysis);
      this.activeCand = this.cands[0]?.id ?? null;
      this.showResults = this.labels.size > 0;
      this.analyzeError = run.stages.analysis?.status === 'failed' ? `分析中斷：${run.stages.analysis.error || ''}` : '';
    } else this.showResults = false;
    // 切分單位：存好的結果；伺服器還在做就顯示進度並輪詢
    this.unitsFile = g.units ?? null;
    this.unitsError = run.stages.units?.status === 'failed' ? run.stages.units.error || '' : '';
    this.unitsRunning = false;
    this.unitsProgress = null;
    if (run.stages.units?.status === 'running') this.syncUnits(id);
    // 政見摘要：存好的結果照常顯示；伺服器還在做就顯示進度並輪詢
    this.summary = g.summary ?? null;
    this.summaryError = run.stages.summary?.status === 'failed' ? run.stages.summary.error || '' : '';
    if (run.stages.summary?.status === 'running') this.syncSummary(id);
    // 這個網頁看著轉錄做完：接著找候選人（和以前載入完逐字稿一樣）
    // 轉錄剛做完就接著看「講者與段落」：自動找完候選人之後，使用者還要標換人點，不要直接跳到下一個沒做的步驟
    if (watched && !speakers && run.stages.speakers?.status !== 'running') {
      this.runSplit({ keepCandidates: true });
      void this.setStep('speakers');
    }
  }

  // 輪詢轉錄的進度（只讀記憶體）；做完就重新打開這筆
  #watchTranscript(id: string, token: number) {
    this.transcribing = { runId: id, progress: this.transcribing?.runId === id ? this.transcribing.progress : null };
    const poll = async () => {
      if (token !== this.#loadToken) return;
      let live;
      try {
        live = await api('GET', `/api/runs/${id}/progress`);
      } catch {}
      if (token !== this.#loadToken) return;
      if (live?.running && live.stage === 'transcript') {
        this.transcribing = { runId: id, progress: live.progress ?? null };
        this.localStage('transcript', 'running');
        this.#transcriptPoll = setTimeout(poll, 1000);
        return;
      }
      let g: FullRun;
      try {
        g = await api('GET', `/api/runs/${id}`);
      } catch {
        this.#transcriptPoll = setTimeout(poll, 1500);
        return;
      }
      if (token !== this.#loadToken) return;
      await this.loadRuns();
      if (g.run.stages.transcript?.status === 'running') {
        this.#transcriptPoll = setTimeout(poll, 1000); // 剛標成進行中、記憶體還沒有進度的空檔
        return;
      }
      if (g.run.stages.transcript?.status === 'failed') {
        this.transcribing = null;
        this.#status(`轉錄失敗：${g.run.stages.transcript.error || ''}`, true);
        return;
      }
      this.#status(`讀到 ${g.transcript?.cues?.length ?? 0} 段字幕`);
      await this.openRun(id, g, { watched: true });
    };
    poll();
  }

  async cancelTranscription() {
    const id = this.transcribing?.runId;
    if (!id) return;
    try {
      await api('POST', `/api/runs/${id}/transcript/cancel`);
    } catch (e) {
      this.#status((e as Error).message, true);
    }
  }

  // ---------- 步驟 2：講者 ----------

  // 目前的標記換算成每個 cue 的講者、段落與略過（資料來源永遠是 turnMarks）
  applyTurnMarks() {
    this.speakers = speakersFromMarks(this.turnMarks, this.rawCues.length);
    this.segments = segmentsFromMarks(this.turnMarks, this.candidates, this.rawCues);
    this.cues = markTrimmed(applyCorrections(this.rawCues, this.corrections), this.segments);
  }
  labelAt(i: number) {
    let sp = MOD;
    for (const m of this.turnMarks) {
      if (m.cue > i) break;
      sp = m.speaker;
    }
    return sp;
  }
  canEditSpeakers = $derived(this.split.state === 'ok' && !this.fixedSpeakers && Boolean(this.runId));
  setSaveStatus(text: string, error = false) {
    this.saveStatus = text;
    this.saveError = error;
  }
  analysisStatus = () => this.runs.find((x) => x.id === this.runId)?.stages?.analysis?.status;

  splitStatus = $derived.by(() => {
    const sp = this.split;
    if (sp.state === 'error') return sp.error;
    if (sp.state === 'running') return this.splitText;
    if (sp.state === 'ok')
      return this.fixedSpeakers ? '範例資料自帶候選人和講者標記。' : this.warning || (this.candidates.length ? `找到 ${this.candidates.length} 位候選人。` : '沒有找到候選人，請自己加入。');
    return '';
  });

  // keepCandidates：轉錄剛做完接著找講者時，使用者確認過的候選人留著（重做「講者與段落」才會丟掉）
  async runSplit({ keepCandidates = false }: { keepCandidates?: boolean } = {}) {
    const token = this.#loadToken;
    if (this.#splitTimer) clearInterval(this.#splitTimer);
    if (this.#assignTimer) clearTimeout(this.#assignTimer);
    // 沒有金鑰也照常呼叫：伺服器會完成這一步，只是候選人是空的，使用者自己加
    this.split = { state: 'running', error: '' };
    this.localStage('speakers', 'running');
    this.turnMarks = [];
    this.corrections = [];
    if (!keepCandidates) this.candidates = [];
    this.warning = null;
    this.applyTurnMarks();
    this.markStale();
    this.#forgetAfter('speakers');
    const t0 = Date.now();
    const tickText = () => (this.splitText = `正在從影片資訊找出候選人（已等待 ${Math.round((Date.now() - t0) / 1000)} 秒）`);
    tickText();
    const timer = setInterval(tickText, 1000);
    this.#splitTimer = timer;
    const runId = this.runId;
    const ac = new AbortController();
    this.#suggestAbort = ac;
    try {
      const r = await api('POST', '/api/speakers', { runId, videoId: this.source?.videoId, cues: this.rawCues.map(({ text, start }) => ({ text, start })) }, ac.signal);
      if (token !== this.#loadToken) return; // 已經看別筆：結果伺服器已經存好，這裡不動畫面
      this.candidates = r.candidates.map((c: Candidate) => ({ id: c.id, number: c.number ?? null, name: c.name }));
      this.moderator = r.moderator ?? null;
      this.corrections = r.corrections || [];
      this.turnMarks = r.marks || [];
      this.warning = r.warning || null;
      this.applyTurnMarks();
      this.split = { state: 'ok', error: '' };
    } catch (e) {
      if (token !== this.#loadToken) return;
      if (ac.signal.aborted) {
        // 使用者取消：這一步沒有完成，可以再按「開始建議」
        this.split = { state: 'idle', error: '' };
        this.localStage('speakers', 'pending');
        this.splitText = '已取消';
      } else {
        this.split = { state: 'error', error: `找候選人失敗：${(e as Error).message}` };
        this.localStage('speakers', 'failed', (e as Error).message);
      }
    } finally {
      clearInterval(timer);
      if (this.#suggestAbort === ac) this.#suggestAbort = null;
    }
    this.loadRuns();
    this.resetAnalysis();
    this.showResults = false;
  }

  // change() 修改 turnMarks / candidates / sections；flagsOnly：只是確認或清除建議的標記、或只改段落種類，不改變任何人的發言
  editAssignment(change: () => void, { flagsOnly = false }: { flagsOnly?: boolean } = {}) {
    if (!this.canEditSpeakers) return;
    if (this.analyzing) return this.setSaveStatus('分析進行中，請先取消分析再改講者', true);
    if (this.summaryRunning) return this.setSaveStatus('政見摘要進行中，請先取消摘要再改講者', true);
    const hasAnalysis = this.labels.size > 0 || this.partial || this.analysisStatus() === 'done';
    const go = () => {
      change();
      this.applyTurnMarks();
      if (hasAnalysis && !flagsOnly) {
        this.resetAnalysis();
        this.showResults = false;
        this.#forgetAfter('speakers');
      }
      this.scheduleSave();
    };
    if (hasAnalysis && !flagsOnly) {
      this.#pendingEdit = go;
      this.editConfirm = true;
    } else go();
  }
  confirmEdit() {
    this.editConfirm = false;
    const go = this.#pendingEdit;
    this.#pendingEdit = null;
    go?.();
  }
  cancelEdit() {
    this.editConfirm = false;
    this.#pendingEdit = null;
  }

  scheduleSave() {
    if (this.#assignTimer) clearTimeout(this.#assignTimer);
    const runId = this.runId!;
    const body = { candidates: this.candidates.map(({ id, number, name }) => ({ id, number, name })), marks: $state.snapshot(this.turnMarks), ...(this.sections ? { sections: $state.snapshot(this.sections) } : {}) };
    this.setSaveStatus('儲存中…');
    const seq = ++this.#saveSeq;
    this.#pendingSave = { runId, body };
    this.#assignTimer = setTimeout(async () => {
      this.#pendingSave = null;
      try {
        await api('PUT', `/api/runs/${runId}/speakers`, body);
        if (seq === this.#saveSeq) this.setSaveStatus('已儲存');
        this.loadRuns();
      } catch (e) {
        this.setSaveStatus(`儲存失敗：${(e as Error).message}`, true);
      }
    }, 600);
  }
  // 還有排隊中的存檔就先送出去（伺服器要用最新存的結果做事）
  async flushSave() {
    if (!this.#pendingSave) return;
    if (this.#assignTimer) clearTimeout(this.#assignTimer);
    const { runId, body } = this.#pendingSave;
    this.#pendingSave = null;
    await api('PUT', `/api/runs/${runId}/speakers`, body);
  }

  // 段落清單：選一輪發言的種類。只改種類不會讓分析作廢（單位和分類不看段落），也不用先確認；
  // 回應的結果是用舊的段落做的，分析那一步和結果會標成過時（repliesStale），可以「只重做回應分析」
  setSections(sections: Section[]) {
    this.editAssignment(() => (this.sections = sections), { flagsOnly: true });
  }

  // 換人點：第 i 句開始是 speaker，前面的句子不變，到下一個換人點為止都是 speaker；已經是換人點就改那個點的講者
  setMark(i: number, speaker: string) {
    if (placeTurnPoint(this.turnMarks, this.rawCues.length, i, speaker) === this.turnMarks) return;
    this.editAssignment(() => (this.turnMarks = placeTurnPoint(this.turnMarks, this.rawCues.length, i, speaker)));
  }
  removeMark(i: number) {
    this.editAssignment(() => (this.turnMarks = removeTurnPoint(this.turnMarks, i)));
  }
  moveMark(from: number, to: number) {
    this.editAssignment(() => (this.turnMarks = moveTurnPoint(this.turnMarks, this.rawCues.length, from, to)));
  }
  // 需要先確認（分析會作廢）的伺服器動作：產生建議、重新找候選人
  #withConfirm(go: () => Promise<void>) {
    if (!this.canEditSpeakers) return;
    if (this.analyzing) return this.setSaveStatus('分析進行中，請先取消分析再改講者', true);
    if (this.summaryRunning) return this.setSaveStatus('政見摘要進行中，請先取消摘要再改講者', true);
    const hasAnalysis = this.labels.size > 0 || this.partial || this.analysisStatus() === 'done';
    if (hasAnalysis) {
      this.#pendingEdit = () => void go();
      this.editConfirm = true;
    } else go();
  }

  // 「重新建議」：只跑講者模型（每一輪的講者和段落種類）；使用者標的換人點和選的種類留著，不重新找候選人。
  // 換人點的位置來自第 1 步的說話者辨識，這裡不會自己分段
  suggesting = $state(false);
  #suggestAbort: AbortController | null = null;
  suggest() {
    this.#withConfirm(() => this.#suggestNow());
  }
  async #suggestNow() {
    const hasAnalysis = this.labels.size > 0 || this.partial || this.analysisStatus() === 'done';
    if (this.#assignTimer) clearTimeout(this.#assignTimer);
    await this.flushSave();
    const ac = new AbortController();
    this.#suggestAbort = ac;
    this.suggesting = true;
    this.setSaveStatus('講者模型建議中…');
    try {
      const r = await api('POST', `/api/runs/${this.runId}/speakers/suggest`, undefined, ac.signal);
      this.turnMarks = r.speakers.marks;
      this.sections = r.speakers.sections ?? null;
      this.applyTurnMarks();
      // 建議可能只改了段落種類：伺服器沒有讓分析作廢就留著
      if (hasAnalysis && r.run?.stages?.analysis?.status === 'pending') {
        this.resetAnalysis();
        this.showResults = false;
      }
      this.loadRuns();
      this.setSaveStatus(r.suggested ? `已加入 ${r.suggested} 個建議` : '這份逐字稿沒有說話者辨識的結果，所以沒有建議');
    } catch (err) {
      if (ac.signal.aborted) this.setSaveStatus('已取消，換人點沒有改');
      else this.setSaveStatus(`產生建議失敗：${(err as Error).message}`, true);
    } finally {
      if (this.#suggestAbort === ac) this.#suggestAbort = null;
      this.suggesting = false;
    }
  }
  // 「取消」：請伺服器停掉講者模型（第一次的建議或重新建議）、不存結果，頁面也不再等；換人點不變
  cancelSuggest() {
    if (!this.#suggestAbort || !this.runId) return;
    void api('POST', `/api/runs/${this.runId}/speakers/cancel`).catch(() => {}); // 伺服器停掉講者模型、不存結果（網頁關掉不會停）
    this.#suggestAbort.abort();
  }

  rediscovering = $state(false);
  // 重新找候選人（例如建立這筆之後才設定了 OpenRouter 金鑰）：伺服器把找到的併進這筆，你加的候選人和標的換人點都保留
  rediscover() {
    const hasAnalysis = this.labels.size > 0 || this.partial || this.analysisStatus() === 'done';
    this.#withConfirm(async () => {
      const runId = this.runId;
      this.rediscovering = true;
      this.setSaveStatus('重新找候選人中…（影片標題、說明和逐字稿開頭會送到 OpenRouter）');
      try {
        await this.flushSave();
        const r = await api('POST', `/api/runs/${runId}/speakers/rediscover`);
        if (this.runId !== runId) return; // 使用者已經看別的分析
        const before = JSON.stringify([this.candidates, this.turnMarks]);
        this.candidates = r.speakers.candidates.map((c: Candidate) => ({ id: c.id, number: c.number ?? null, name: c.name }));
        this.moderator = r.speakers.moderator ?? null;
        this.turnMarks = r.speakers.marks;
        this.sections = r.speakers.sections ?? null;
        this.applyTurnMarks();
        if (hasAnalysis && r.run.stages.analysis?.status === 'pending') {
          this.resetAnalysis(); // 講者變了，伺服器已經把分析作廢
          this.showResults = false;
        }
        this.loadRuns();
        const changed = before !== JSON.stringify([this.candidates, this.turnMarks]);
        this.setSaveStatus(
          !changed
            ? '沒有找到新的候選人，也沒有新的建議'
            : `已加入 ${r.addedCandidates} 位候選人；目前有 ${r.suggested} 個建議換人點${r.skippedCandidates ? `（還有 ${r.skippedCandidates} 位放不下，最多 12 位）` : ''}`
        );
      } catch (err) {
        this.setSaveStatus(`重新找候選人失敗：${(err as Error).message}`, true);
      } finally {
        this.rediscovering = false;
      }
    });
  }

  saveCandidate(id: string | null, name: string, number: number | null) {
    this.editAssignment(() => {
      if (id) this.candidates = this.candidates.map((c) => (c.id === id ? { ...c, name, number } : c));
      else {
        const next = Math.max(0, ...this.candidates.map((c) => Number(/^c(\d+)$/.exec(c.id)?.[1]) || 0)) + 1;
        this.candidates = [...this.candidates, { id: `c${next}`, number: number ?? nextNumber(this.candidates.map((c) => c.number)), name }];
      }
    });
  }
  // 拖曳換候選人的順序：順序換了，原本那一組號次照新的順序重新分配（有分析時和改名字一樣要先確認）
  moveCandidate(from: number, to: number) {
    this.editAssignment(() => (this.candidates = moveCandidate(this.candidates, from, to)));
  }
  // 刪掉候選人：他的換人點改成主持人
  deleteCandidate(id: string) {
    this.editAssignment(() => {
      this.candidates = this.candidates.filter((c) => c.id !== id);
      this.turnMarks = this.turnMarks.map((m) => (m.speaker === id ? { cue: m.cue, speaker: MOD } : m));
    });
  }

  // ---------- 步驟 3：分析 ----------

  // 分析用的講者：略過的 cue 一律當成 'trimmed'，不是候選人，所以不會被送去分類
  analysisSpeakers = () => this.speakers.map((sp, i) => (this.cues[i]?.trimmed ? 'trimmed' : sp));

  // 這份分析用的單位：存檔裡的分組（第 4 版）；還沒有分析時用強標點切出的句子（第 3 版）估算
  unitOpts() {
    return this.groups ? { version: 4 as const, groups: this.groups, minChars: this.unitMinChars } : { version: 3 as const, minChars: this.unitMinChars };
  }
  currentSentences = () => buildSentences(this.cues, this.analysisSpeakers(), this.unitOpts());
  analysisExpected() {
    const ids = new Set(this.cands.map((c) => c.id));
    return this.currentSentences().filter((s) => ids.has(s.speaker)).length;
  }

  // 說明的花費前面都放它對應的按鈕名稱（開始分析／重新分析…），由畫面加
  analyzeInfo = $derived.by(() => {
    if (this.split.state !== 'ok') {
      const text = this.split.state === 'running' ? '講者切分完成後才能分析。' : '需要先成功切分講者才能分析。';
      return { text, counts: text, estimate: '', items: 0 };
    }
    const sents = buildSentences(this.cues, this.analysisSpeakers(), this.unitOpts());
    const ids = new Set(this.cands.map((c) => c.id));
    const items = sents.filter((s) => ids.has(s.speaker));
    const k = this.config?.contextBefore ?? 4;
    const ctx = (s: Sentence) => sents.slice(Math.max(0, s.idx - k), s.idx).map((p) => `${this.who(p.speaker).label}：${p.text}`);
    const chars = items.reduce((n, s) => n + s.text.length + ctx(s).join('').length, 0);
    const skipped = sents.filter((s) => s.speaker === 'trimmed').length;
    const counts = `候選人發言共 ${items.length} 句，主持人等其他 ${sents.length - items.length - skipped} 句不分析${skipped ? `，略過的內容 ${skipped} 句也不分析` : ''}。`;
    const estimate = formatEstimate(classifyEstimate(chars, items.length)) + this.#linkText(sents, ids);
    return { text: counts + estimate, counts, estimate, items: items.length };
  });
  // 第 4 版另外要找回應連結（OpenRouter）：整場逐字稿的字數、候選人的輪數；沒有用模型（模擬）就沒有這一段
  #linkText(sents: Sentence[], ids: Set<string>): string {
    const linkModel = this.config?.links?.model;
    if (!linkModel) return '';
    const kept = sents.filter((s) => s.speaker !== 'trimmed');
    const linkTurns = kept.filter((s, k) => ids.has(s.speaker) && kept[k - 1]?.speaker !== s.speaker).length;
    const linkChars = kept.reduce((n, s) => n + s.text.length, 0);
    return `找回應連結${formatEstimate(linkEstimate(linkChars, linkTurns, linkModel))}`;
  }
  // 「只重做回應分析」的粗估：主持人和媒體的單位（本文和前後文）、這份分析的判斷和追問數目（Jev），加上找回應連結
  repliesInfo = $derived.by(() => {
    if (!this.sentences.length) return '';
    const ids = new Set(this.cands.map((c) => c.id));
    const kept = this.sentences.filter((s) => s.speaker !== 'trimmed');
    const before = this.config?.contextBefore ?? 4;
    let hostChars = 0;
    let hostUnits = 0;
    kept.forEach((s, k) => {
      if (ids.has(s.speaker)) return;
      hostUnits++;
      hostChars += kept.slice(Math.max(0, k - before), k + 3).reduce((n, p) => n + p.text.length, 0);
    });
    return `只重做回應分析${formatEstimate(replyJevEstimate(hostChars, hostUnits, this.judgments.size, this.followUps.size))}${this.#linkText(this.sentences, ids)}`;
  });

  // 第 2 步的說明：換人點和輪次，加上講者模型的粗估（送整份逐字稿的文字）
  speakersInfo = $derived.by(() => {
    const chars = this.cues.reduce((n, c) => n + c.text.length, 0);
    const est = formatEstimate(turnModelEstimate(chars, this.config?.speakers?.model));
    const turns = this.unitTurns.length;
    return `${this.turnMarks.length} 個換人點、${turns} 輪發言。重新建議${est}`; // 這一行只在建議做完之後出現，所以是「重新建議」
  });

  // 第 5 步的說明：每位候選人送出去的政見句子（和伺服器一樣截掉太多的），加上粗估
  summaryInfo = $derived.by(() => {
    const per = policyInputs({ sentences: this.sentences, labels: this.viewLabels, overrides: this.overrides, candidates: this.candidates }).filter((p) => p.inputs.length);
    const sent = per.map((p) => capInputs(p.inputs).inputs);
    const n = sent.reduce((k, x) => k + x.length, 0);
    const chars = sent.reduce((k, x) => k + x.reduce((m, i) => m + i.text.length, 0), 0);
    return { counts: `${per.length} 位候選人共 ${n} 句政見句子。`, estimate: formatEstimate(summaryEstimate(chars, per.length, this.config?.speakers?.model)) };
  });

  resetAnalysis() {
    this.stopAnalysisPoll();
    this.stopSummaryPoll();
    this.summary = null;
    this.summaryRunning = false;
    this.summaryProgress = null;
    this.summaryError = '';
    this.analyzing = false;
    this.partial = false;
    this.analysisProgress = null;
    this.sentences = [];
    this.groups = null;
    this.analysisMinChars = null;
    this.labels.clear();
    this.overrides.clear();
    this.edits.clear();
    this.hostActs.clear();
    this.replies.clear();
    this.judgments.clear();
    this.followUps.clear();
    this.points = null;
    this.analysisSections = null;
    this.meta = null;
    this.stale = false;
  }
  markStale() {
    if (this.labels.size) this.stale = true;
  }
  stopAnalysisPoll() {
    if (this.#analysisPoll) clearInterval(this.#analysisPoll);
    this.#analysisPoll = null;
  }
  stopSummaryPoll() {
    if (this.#summaryPoll) clearInterval(this.#summaryPoll);
    this.#summaryPoll = null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  applyAnalysis(a: any) {
    this.labels.clear();
    for (const [k, v] of a.labels) this.labels.set(k, v);
    this.overrides.clear();
    for (const [k, v] of a.overrides) this.overrides.set(k, v);
    this.edits.clear();
    for (const [k, v] of Object.entries(a.edits ?? {})) this.edits.set(k, v as LabelEdit);
    this.hostActs.clear();
    for (const [k, v] of a.hostActs ?? []) this.hostActs.set(k, v);
    this.replies.clear();
    for (const [k, v] of a.replies ?? []) this.replies.set(k, v);
    this.judgments.clear();
    for (const [k, v] of a.judgments ?? []) this.judgments.set(k, v);
    this.followUps.clear();
    for (const [k, v] of a.followUps ?? []) this.followUps.set(k, v);
    this.points = a.points ?? null;
    this.analysisSections = a.sections ?? null;
    this.meta = a.meta;
    this.partial = a.complete === false; // 舊版網頁存的檔沒有 complete，視為完成
    this.groups = a.groups;
    this.analysisMinChars = a.settings?.minUnitChars ?? null;
    this.sentences = this.currentSentences();
    if (!this.cands.some((c) => c.id === this.activeCand)) this.activeCand = this.cands[0]?.id ?? null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  showAnalysisProgress(p: any) {
    if (!p?.total) this.analysisProgress = { done: 0, total: 1, text: '分析開始中…' };
    else this.analysisProgress = { done: p.done, total: p.total, text: p.phase === 'split' ? `切分單位 ${p.done} / ${p.total} 輪發言（可以關掉網頁，伺服器會繼續跑）` : p.phase === 'host' ? `判斷主持人和媒體的發言 ${p.done} / ${p.total}` : p.phase === 'link' ? `找出每個單位在回應誰 ${p.done} / ${p.total} 輪（可以關掉網頁，伺服器會繼續跑）` : p.phase === 'points' ? '整理討論點（約一分半；可以關掉網頁，伺服器會繼續跑）' : p.phase === 'answer' ? `判斷問題有沒有被回答 ${p.done} / ${p.total}` : p.phase === 'followup' ? `判斷追問 ${p.done} / ${p.total}` : p.phase === 'recheck-labels' ? `複查低信心的分類 ${p.done} / ${p.total} 批` : p.phase === 'recheck-answers' ? `複查低信心的回答判斷 ${p.done} / ${p.total} 批` : p.phase === 'recheck-followups' ? `複查低信心的追問 ${p.done} / ${p.total} 批` : `分類中 ${p.done} / ${p.total} 句（可以關掉網頁，伺服器會繼續跑）` };
  }

  // 讀這一筆目前的狀態並顯示；還在跑就繼續定時讀
  async syncAnalysis(runId: string, { scroll = false }: { scroll?: boolean } = {}) {
    // 先問伺服器記憶體裡的進度（不讀任何檔案）；還在跑就只更新進度條，不在跑才載入完整的分析
    let live = null;
    try {
      live = await api('GET', `/api/runs/${runId}/progress`);
    } catch {}
    if (this.runId !== runId) return; // 使用者已經看別的分析：不要動畫面
    const keepPolling = () => {
      if (!this.#analysisPoll) this.#analysisPoll = setInterval(() => this.syncAnalysis(runId), 1500);
    };
    if (live?.running && live.stage === 'analysis') {
      this.analyzing = true;
      this.showAnalysisProgress(live.progress);
      this.localStage('analysis', 'running');
      return keepPolling();
    }
    let g: FullRun;
    try {
      g = await api('GET', `/api/runs/${runId}`);
    } catch {
      return;
    }
    if (this.runId !== runId) return;
    const r = this.runs.find((x) => x.id === runId);
    if (r) r.stages = g.run.stages;
    const st = g.run.stages.analysis || { status: 'pending' };
    if (st.status === 'running') {
      // 步驟剛標成 running、記憶體裡還沒有進度的空檔：照舊顯示並繼續輪詢
      this.analyzing = true;
      this.showAnalysisProgress(st.progress);
      return keepPolling();
    }
    const wasRunning = this.analyzing;
    this.stopAnalysisPoll();
    this.analyzing = false;
    this.analysisProgress = null;
    this.analyzeError = st.status === 'failed' ? `分析中斷：${st.error || ''}` : '';
    if (g.analysis) this.applyAnalysis(g.analysis);
    if (this.labels.size) {
      this.showResults = true;
      if (scroll && wasRunning) this.scrollToResults = Date.now();
    }
    this.loadRuns();
  }
  scrollToResults = $state(0);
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
    await this.flushSave();
    await this.setStep('units');
  }

  // ---------- 切分單位 ----------

  // 目前講者分段下要切的輪次、每一輪對上的單位（講者改了之後，改到的輪次就沒有單位）
  // 短句併入鄰句的字數：有分析就用分析存的，再來是切分單位存的，都沒有就用設定頁現在的值
  get unitMinChars(): number {
    return this.analysisMinChars ?? this.unitsFile?.minUnitChars ?? this.config?.minUnitChars ?? MIN_UNIT_CHARS;
  }
  unitTurns = $derived(this.showSteps ? splitTurns(this.cues, this.analysisSpeakers(), this.unitsFile?.minUnitChars ?? this.config?.minUnitChars) : []);
  unitsHave = $derived(unitsOf(this.unitsFile, this.unitTurns));
  /** 需要使用者選講者的換人點（說話者辨識建議、但不知道是誰） */
  unknownMarks = $derived(this.turnMarks.filter((m) => m.unknown).length);
  unitsDone = $derived(this.currentRun?.stages?.units?.status === 'done');

  async syncUnits(runId: string) {
    let live = null;
    try {
      live = await api('GET', `/api/runs/${runId}/progress`);
    } catch {}
    if (this.runId !== runId) return;
    const keepPolling = () => {
      if (!this.#unitsPoll) this.#unitsPoll = setInterval(() => this.syncUnits(runId), 1000);
    };
    if (live?.running && live.stage === 'units') {
      this.unitsRunning = true;
      this.unitsProgress = live.progress?.total ? { done: live.progress.done ?? 0, total: live.progress.total } : null;
      this.localStage('units', 'running');
      return keepPolling();
    }
    let g: FullRun;
    try {
      g = await api('GET', `/api/runs/${runId}`);
    } catch {
      return;
    }
    if (this.runId !== runId) return;
    const r = this.runs.find((x) => x.id === runId);
    if (r) r.stages = g.run.stages;
    const st = g.run.stages.units || { status: 'pending' };
    if (st.status === 'running') {
      this.unitsRunning = true;
      return keepPolling();
    }
    this.stopUnitsPoll();
    this.unitsRunning = false;
    this.unitsProgress = null;
    this.unitsFile = g.units ?? null;
    this.unitsError = st.status === 'failed' ? st.error || '' : '';
    this.loadRuns();
  }
  stopUnitsPoll() {
    if (this.#unitsPoll) clearInterval(this.#unitsPoll);
    this.#unitsPoll = null;
  }

  // changed：只切還沒有單位的輪次（第 2 步改到的或從沒切過的）；all：丟掉存好的單位，每一輪都重切
  async startUnits(mode: 'changed' | 'all' = 'changed') {
    if (!this.runId) return;
    const runId = this.runId;
    this.unitsError = '';
    try {
      await this.flushSave();
      await api('POST', `/api/runs/${runId}/units`, { mode });
      this.#forgetAfter('units');
      this.localStage('units', 'running');
      await this.syncUnits(runId);
    } catch (e) {
      this.unitsError = (e as Error).message;
    }
  }
  async cancelUnits() {
    if (!this.runId) return;
    try {
      await api('POST', `/api/runs/${this.runId}/units/cancel`);
    } catch (e) {
      this.unitsError = (e as Error).message;
    }
  }

  // restart：從第 1 批重跑；continue：只做沒做完的；replies：只重做回應的四個階段（分類和修正留著，政見摘要也留著）
  async startAnalysis(mode: 'restart' | 'continue' | 'replies') {
    if (!this.runId) return;
    const runId = this.runId;
    this.analyzeError = '';
    try {
      await this.flushSave();
      await api('POST', `/api/runs/${runId}/analysis`, { mode });
      if (mode === 'restart') {
        this.resetAnalysis();
        this.showResults = false;
        this.#forgetAfter('analysis');
      }
      if (mode === 'replies') {
        // 伺服器已經拿掉舊的回應結果：畫面也不再顯示
        this.hostActs.clear();
        this.replies.clear();
        this.judgments.clear();
        this.followUps.clear();
      }
      this.stale = false;
      await this.syncAnalysis(runId, { scroll: true });
    } catch (e) {
      this.analyzeError = (e as Error).message;
    }
  }
  async cancelAnalysis() {
    if (!this.runId) return;
    try {
      await api('POST', `/api/runs/${this.runId}/analysis/cancel`);
    } catch (e) {
      this.analyzeError = (e as Error).message;
    }
  }

  // ---------- 政見摘要 ----------

  // 分析完成（不是部分結果、沒有在跑）才能做摘要
  canSummarize = $derived(this.labels.size > 0 && !this.partial && !this.analyzing && !this.summaryRunning && !this.stale && this.analysisStatus() === 'done');

  async syncSummary(runId: string) {
    let live = null;
    try {
      live = await api('GET', `/api/runs/${runId}/progress`);
    } catch {}
    if (this.runId !== runId) return;
    const keepPolling = () => {
      if (!this.#summaryPoll) this.#summaryPoll = setInterval(() => this.syncSummary(runId), 1500);
    };
    if (live?.running && live.stage === 'summary') {
      this.summaryRunning = true;
      this.summaryProgress = live.progress?.total ? { done: live.progress.done ?? 0, total: live.progress.total } : null;
      this.localStage('summary', 'running');
      return keepPolling();
    }
    let g: FullRun;
    try {
      g = await api('GET', `/api/runs/${runId}`);
    } catch {
      return;
    }
    if (this.runId !== runId) return;
    const r = this.runs.find((x) => x.id === runId);
    if (r) r.stages = g.run.stages;
    const st = g.run.stages.summary || { status: 'pending' };
    if (st.status === 'running') {
      this.summaryRunning = true; // 步驟剛標成 running、記憶體裡還沒有進度的空檔
      return keepPolling();
    }
    this.stopSummaryPoll();
    this.summaryRunning = false;
    this.summaryProgress = null;
    this.summary = g.summary ?? null;
    this.summaryError = st.status === 'failed' ? st.error || '' : '';
    this.loadRuns();
  }

  async startSummary(mode: 'restart' | 'continue') {
    if (!this.runId) return;
    const runId = this.runId;
    this.summaryError = '';
    if (this.view === 'run' && !this.stepPick) this.stepPick = 'summary'; // 摘要做完時留在政見摘要這一步，不要自己換到分析結果
    try {
      await this.flushSave();
      await this.flushOverrides(); // 摘要要用最新的類別
      await api('POST', `/api/runs/${runId}/summary`, { mode });
      if (mode === 'restart') this.summary = null;
      this.localStage('summary', 'running');
      await this.syncSummary(runId);
    } catch (e) {
      this.summaryError = (e as Error).message;
    }
  }
  async cancelSummary() {
    if (!this.runId) return;
    try {
      await api('POST', `/api/runs/${this.runId}/summary/cancel`);
    } catch (e) {
      this.summaryError = (e as Error).message;
    }
  }

  // ---------- 步驟 4：結果 ----------

  // 分析本身由伺服器跑並存檔；網頁只會存「手動改的類別」
  // 改一個問題對某位候選人的判斷（鍵是「問題:候選人」）
  setJudgment(key: string, patch: LabelEdit) {
    const edit = trimJudgment({ ...this.edits.get(key), ...patch }, this.judgments.get(key));
    if (edit) this.edits.set(key, edit);
    else this.edits.delete(key);
    this.#queueCorrections();
  }
  setOverride(id: string, fn: string) {
    if (fn === this.labels.get(id)?.function) this.overrides.delete(id);
    else this.overrides.set(id, fn);
    this.#queueCorrections();
  }
  // 改一句的細節：只留下和模型不一樣的欄位，改回模型的值就不留
  setEdit(id: string, patch: LabelEdit) {
    const edit = trimEdit({ ...this.edits.get(id), ...patch }, this.labels.get(id), { parent: this.replies.get(id) ?? null, followUp: this.followUps.get(id)?.kind ?? null, points: this.modelUnitPoints.get(id) ?? [] });
    if (edit) this.edits.set(id, edit);
    else this.edits.delete(id);
    this.#queueCorrections();
  }
  // 改一個單位在哪些討論點（全部列出來；[] 是都不在）。和模型一樣就不留
  setPoints(id: string, ids: string[]) {
    this.setEdit(id, { points: ids });
  }
  /** 復原：這個單位的討論點回到模型的 */
  restorePoints(id: string) {
    this.setEdit(id, { points: this.modelUnitPoints.get(id) ?? [] });
  }
  // 改討論點的標題：空的或和模型一樣就不留
  setPointTitle(id: string, title: string) {
    const model = this.points?.find((p) => p.id === id);
    if (!model) return;
    const edit = trimPointTitle(title, model.title);
    if (edit) this.edits.set(id, edit);
    else this.edits.delete(id);
    this.#queueCorrections();
  }
  // 換結果的分頁：記在網址的 ?tab=（重新載入還是同一個分頁）
  async setResultsTab(tab: ResultsTab) {
    this.resultsTab = tab;
    if (this.view === 'run') await goto(`?step=analysis${tab === 'stats' ? '' : `&tab=${tab}`}`, { replace: true, reset: false });
  }
  #queueCorrections() {
    if (this.#overrideTimer) clearTimeout(this.#overrideTimer);
    const runId = this.runId;
    if (runId && this.labels.size) this.#pendingOverrides = { runId, body: { overrides: [...this.overrides.entries()], edits: Object.fromEntries(this.edits) } };
    this.#overrideTimer = setTimeout(() => void this.flushOverrides(), 500);
  }
  // 手動改的類別 0.5 秒後才存；要依它做事（例如政見摘要）之前先立刻存好
  async flushOverrides() {
    if (this.#overrideTimer) clearTimeout(this.#overrideTimer);
    this.#overrideTimer = null;
    const p = this.#pendingOverrides;
    this.#pendingOverrides = null;
    if (p) {
      await api('PUT', `/api/runs/${p.runId}/overrides`, p.body).catch(() => {});
      this.overridesSaved++;
    }
  }
}

export const app = new AppState();
export { MOD, OTHER, SKIP };
