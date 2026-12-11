// 一個步驟在伺服器上的工作（轉錄、切分單位、逐句分類、政見摘要），在網頁這邊的樣子：開始、取消、輪詢進度、做完套用結果。
// 每一步一個 StepJob（app.jobs.X）；元件只讀 running / progressText / error，按鈕呼叫 start / cancel。
// 輪詢：先問伺服器記憶體裡的進度（不讀檔案）；還在跑就只更新進度，不在跑才讀完整的分析，交給 onDone 套用。
// 每 interval 毫秒問一次（setTimeout 一個接一個，慢的請求不會疊在一起）；看的分析換了（isCurrent 不成立）就不動畫面、不再問
import type { SavedRun } from '#lib/rule/saved-run.ts';
import type { Progress, StageName, StageState } from '#lib/definition/type/run.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Api = (method: string, url: string, body?: unknown, signal?: AbortSignal) => Promise<any>;
/** GET /api/runs/:id 的回應（run 加上各步驟的結果檔） */
export type LoadedRun = SavedRun;
export type StartBody = Record<string, unknown>;

export interface StepJobOptions {
  stage: StageName;
  api: Api;
  /** 現在開著的分析（start / cancel 用；看著的那筆優先） */
  runId: () => string | null;
  /** 這次輪詢還算數嗎：看的還是這筆（轉錄看的是「這次載入」） */
  isCurrent: (runId: string) => boolean;
  /** 把這一步在網頁上標成進行中（橫幅的圓圈） */
  setStage: (status: 'running') => void;
  /** 進度的文字；沒給就是「n / N」 */
  describe?: (progress: Progress | null) => string;
  /** 失敗的步驟顯示的錯誤 */
  failText?: (error: string) => string;
  /** 送出開始的請求之前（存好講者、使用者的修正…）；丟錯誤就不開始 */
  before?: (body: StartBody) => Promise<void> | void;
  /** 伺服器接受開始之後、開始輪詢之前（清掉畫面上會作廢的結果…） */
  after?: (body: StartBody) => void;
  /** 伺服器接受開始時回的這一筆（步驟狀態以它為準：這一步進行中，伺服器已經作廢的步驟） */
  onStarted?: (run: { id: string; stages: unknown }) => void;
  /** 每次讀到完整的分析（更新分析清單裡這筆的步驟狀態） */
  onLoaded?: (g: LoadedRun) => void;
  /** 這一步不在跑了（做完、失敗、被取消）：套用結果 */
  onDone: (g: LoadedRun, state: StageState) => Promise<void> | void;
  interval?: number;
}

export class StepJob {
  running = $state(false);
  progress = $state<Progress | null>(null);
  error = $state('');
  progressText = $derived.by(() =>
    this.#o.describe
      ? this.#o.describe(this.progress)
      : this.progress?.total
        ? `${this.progress.done ?? 0} / ${this.progress.total}`
        : '',
  );

  #o: StepJobOptions;
  #watching: string | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: StepJobOptions) {
    this.#o = options;
  }

  get stage(): StageName {
    return this.#o.stage;
  }

  /** 看著這筆正在跑的這一步：一直輪詢到它不在跑。回傳第一次輪詢 */
  watch(runId: string): Promise<void> {
    this.stop();
    this.#watching = runId;
    this.running = true; // 只看正在跑的步驟：第一次回答之前就顯示進行中
    return this.#poll(runId);
  }

  /** 不再輪詢（關掉或換了分析）；畫面上的狀態留著 */
  stop(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
    this.#watching = null;
  }

  /** 清掉狀態（換了分析） */
  reset(): void {
    this.stop();
    this.running = false;
    this.progress = null;
    this.error = '';
  }

  /** 開始這一步：before → POST → after → 標成進行中 → 輪詢。請求失敗就顯示錯誤、不輪詢 */
  async start(body: StartBody = {}): Promise<void> {
    const runId = this.#o.runId();
    if (!runId) return;
    this.error = '';
    try {
      await this.#o.before?.(body);
      const r = await this.#o.api('POST', `/api/runs/${runId}/${this.#o.stage}`, body);
      this.#o.after?.(body);
      if (r?.run && this.#o.onStarted) this.#o.onStarted(r.run);
      else this.#o.setStage('running');
      this.running = true;
    } catch (e) {
      this.error = (e as Error).message;
      return;
    }
    await this.watch(runId);
  }

  async cancel(): Promise<void> {
    const runId = this.#watching ?? this.#o.runId();
    if (!runId) return;
    try {
      await this.#o.api('POST', `/api/runs/${runId}/${this.#o.stage}/cancel`);
    } catch (e) {
      this.error = (e as Error).message;
    }
  }

  #stillWatching = (runId: string) => this.#watching === runId && this.#o.isCurrent(runId);

  #again(runId: string) {
    if (this.#watching !== runId) return;
    this.#timer = setTimeout(() => void this.#poll(runId), this.#o.interval ?? 1000);
  }

  async #poll(runId: string): Promise<void> {
    const o = this.#o;
    this.#timer = null;
    let live: { running?: boolean; stage?: string; progress?: Progress | null } | null = null;
    try {
      live = await o.api('GET', `/api/runs/${runId}/progress`);
    } catch {}
    if (!this.#stillWatching(runId)) return;
    if (live?.running && live.stage === o.stage) {
      this.running = true;
      this.progress = live.progress ?? null;
      o.setStage('running');
      return this.#again(runId);
    }
    let g: LoadedRun;
    try {
      g = await o.api('GET', `/api/runs/${runId}`);
    } catch {
      return this.#again(runId); // 讀不到：等一下再試
    }
    if (!this.#stillWatching(runId)) return;
    o.onLoaded?.(g);
    const st: StageState = g.run.stages[o.stage] ?? { status: 'pending' };
    if (st.status === 'running') {
      // 剛標成進行中、記憶體裡還沒有進度的空檔：照舊顯示並繼續輪詢
      this.running = true;
      if (st.progress) this.progress = st.progress;
      return this.#again(runId);
    }
    this.stop();
    this.running = false;
    this.progress = null;
    this.error = st.status === 'failed' ? (o.failText ? o.failText(st.error || '') : st.error || '') : '';
    await o.onDone(g, st);
  }
}
