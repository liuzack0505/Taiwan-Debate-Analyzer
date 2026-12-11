// 分析紀錄和分區（首頁、側欄、每一筆所在的分區）：伺服器上的清單，加上「這一步剛開始／失敗」先畫在畫面上（localStage），
// 下一次 loadRuns 以伺服器為準。失敗的寫入丟出錯誤，讓側欄或卡片顯示
import { goto } from '$app/navigation';
import { UNSORTED, type Collection } from '#lib/rule/collections.ts';
import type { Api } from './step-job.svelte.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RunSummary = {
  id: string;
  createdAt?: string;
  source?: any;
  candidates?: string[];
  stages?: any;
  published?: boolean;
  unreadable?: boolean;
  error?: string;
};

const COLLECTION_KEY = 'debate-analyzer.collection';

export class Catalog {
  /** 伺服器上所有分析的摘要 */
  runs = $state<RunSummary[]>([]);
  /** 分區（照使用者排的順序）；不在任何一區的分析是未歸類 */
  collections = $state<Collection[]>([]);
  /** 首頁正在看的分區（網址的 ?collection=） */
  collection = $state<string>(UNSORTED);

  #api: Api;
  #onStages: (id: string, before: RunSummary['stages'], after: RunSummary['stages']) => void;
  /** onStages：伺服器說某一筆的步驟狀態變了（讀清單或讀到一筆時）；畫面用它跟著伺服器清掉作廢的結果 */
  constructor({
    api,
    onStages = () => {},
  }: { api: Api; onStages?: (id: string, before: RunSummary['stages'], after: RunSummary['stages']) => void }) {
    this.#api = api;
    this.#onStages = onStages;
  }

  find(id: string | null): RunSummary | undefined {
    return id ? this.runs.find((x) => x.id === id) : undefined;
  }

  async loadRuns(): Promise<void> {
    try {
      const [r, s] = await Promise.all([this.#api('GET', '/api/runs'), this.#api('GET', '/api/collections')]);
      const before = new Map(this.runs.map((x) => [x.id, x.stages]));
      this.runs = r.runs;
      this.collections = s.collections;
      for (const x of this.runs) if (before.has(x.id)) this.#onStages(x.id, before.get(x.id), x.stages);
    } catch {}
  }

  /** 刪除一次分析（伺服器會停掉進行中的步驟、取消發佈）；成功就從清單和分區拿掉，失敗丟出錯誤 */
  async deleteRun(id: string): Promise<void> {
    await this.#api('DELETE', `/api/runs/${id}`);
    this.runs = this.runs.filter((r) => r.id !== id);
    this.collections = this.collections.map((s) => ({ ...s, runs: s.runs.filter((r) => r !== id) }));
  }

  /** 伺服器回了一筆的步驟狀態（讀到一筆、開始一步、存講者）：清單裡這筆跟著更新 */
  patch(runId: string, stages: unknown): void {
    const r = this.find(runId);
    if (!r) return;
    const before = r.stages;
    r.stages = stages;
    this.#onStages(runId, before, stages);
  }

  /** 這一筆的某一步剛剛開始／失敗（只有網頁自己知道的，例如找候選人的請求）：先在畫面上反映（之後 loadRuns 會用伺服器上的為準） */
  localStage(runId: string | null, stage: string, status: string, error?: string): void {
    const r = this.find(runId);
    if (r?.stages) r.stages[stage] = { ...r.stages[stage], status, error: status === 'failed' ? error : undefined };
  }

  // ---- 分區 ----

  /** 首頁選一個分區：記在網址和這個瀏覽器（下次沒有 ?collection= 時打開它） */
  pickCollection(id: string): void {
    this.collection = id;
    try {
      localStorage.setItem(COLLECTION_KEY, id);
    } catch {}
    void goto(`/?collection=${encodeURIComponent(id)}`, { replace: true, shallow: true });
  }
  /** 打開首頁：網址的 ?collection=，沒有就是上次選的，再沒有就是未歸類 */
  openCollection(fromUrl: string | null): void {
    let last: string | null = null;
    try {
      last = localStorage.getItem(COLLECTION_KEY);
    } catch {}
    this.collection = fromUrl || last || UNSORTED;
  }
  async createCollection(name: string): Promise<Collection> {
    this.collections = (await this.#api('POST', '/api/collections', { name })).collections;
    return this.collections[this.collections.length - 1];
  }
  async renameCollection(id: string, name: string): Promise<void> {
    this.collections = (await this.#api('PATCH', `/api/collections/${id}`, { name })).collections;
  }
  async deleteCollection(id: string): Promise<void> {
    this.collections = (await this.#api('DELETE', `/api/collections/${id}`)).collections;
  }
  async orderCollections(ids: string[]): Promise<void> {
    this.collections = (await this.#api('PUT', '/api/collections/order', { ids })).collections;
  }
  /** 把一筆移到某個分區；collection 是 null 就是移到未歸類 */
  async moveRun(runId: string, collection: string | null): Promise<void> {
    this.collections = (await this.#api('PUT', `/api/runs/${runId}/collection`, { collection })).collections;
  }
}
