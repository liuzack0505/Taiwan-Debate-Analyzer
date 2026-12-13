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
  runs = $state<RunSummary[]>([]);
  collections = $state<Collection[]>([]);
  collection = $state<string>(UNSORTED);

  #api: Api;
  #onStages: (id: string, before: RunSummary['stages'], after: RunSummary['stages']) => void;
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

  async deleteRun(id: string): Promise<void> {
    await this.#api('DELETE', `/api/runs/${id}`);
    this.runs = this.runs.filter((r) => r.id !== id);
    this.collections = this.collections.map((s) => ({ ...s, runs: s.runs.filter((r) => r !== id) }));
  }

  patch(runId: string, stages: unknown): void {
    const r = this.find(runId);
    if (!r) return;
    const before = r.stages;
    r.stages = stages;
    this.#onStages(runId, before, stages);
  }

  localStage(runId: string | null, stage: string, status: string, error?: string): void {
    const r = this.find(runId);
    if (r?.stages) r.stages[stage] = { ...r.stages[stage], status, error: status === 'failed' ? error : undefined };
  }

  pickCollection(id: string): void {
    this.collection = id;
    try {
      localStorage.setItem(COLLECTION_KEY, id);
    } catch {}
    void goto(`/?collection=${encodeURIComponent(id)}`, { replace: true, shallow: true });
  }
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
  async moveRun(runId: string, collection: string | null): Promise<void> {
    this.collections = (await this.#api('PUT', `/api/runs/${runId}/collection`, { collection })).collections;
  }
}
