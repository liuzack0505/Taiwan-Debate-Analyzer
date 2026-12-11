import type { SavedRun } from '#lib/rule/saved-run.ts';
import type { Progress, StageName, StageState } from '#lib/definition/type/run.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Api = (method: string, url: string, body?: unknown, signal?: AbortSignal) => Promise<any>;
export type LoadedRun = SavedRun;
export type StartBody = Record<string, unknown>;

export interface StepJobOptions {
  stage: StageName;
  api: Api;
  runId: () => string | null;
  isCurrent: (runId: string) => boolean;
  setStage: (status: 'running') => void;
  describe?: (progress: Progress | null) => string;
  failText?: (error: string) => string;
  before?: (body: StartBody) => Promise<void> | void;
  after?: (body: StartBody) => void;
  onStarted?: (run: { id: string; stages: unknown }) => void;
  onLoaded?: (g: LoadedRun) => void;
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

  watch(runId: string): Promise<void> {
    this.stop();
    this.#watching = runId;
    this.running = true; // 只看正在跑的步驟：第一次回答之前就顯示進行中
    return this.#poll(runId);
  }

  stop(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
    this.#watching = null;
  }

  reset(): void {
    this.stop();
    this.running = false;
    this.progress = null;
    this.error = '';
  }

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
    // setTimeout 一個接一個，慢的請求不會疊在一起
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
      return this.#again(runId);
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
