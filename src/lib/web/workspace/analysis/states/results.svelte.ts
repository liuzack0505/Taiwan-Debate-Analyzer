import { SvelteMap } from 'svelte/reactivity';
import { exchangeView, pointChains, pointsOf } from '#lib/rule/exchanges.ts';
import { trimEdit, withEdits, type LabelEdit } from '#lib/rule/label-edits.ts';
import { policyInputs, staleCandidates } from '#lib/rule/policy.ts';
import { unitsAsAnalysed, type AnalysisMeta, type SavedRun } from '#lib/rule/saved-run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Point, Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { DebouncedSave } from '../../../debounced-save.svelte.ts';
import type { Api } from '../../../step-job.svelte.ts';

export interface ResultsHost {
  api: Api;
  runId: () => string | null;
  candidates: () => Candidate[];
}

export class Results {
  sentences = $state<Sentence[]>([]);
  groups = $state<number[] | null>(null);
  labels = new SvelteMap<string, Label>();
  overrides = new SvelteMap<string, string>();
  edits = new SvelteMap<string, LabelEdit>();
  links = new SvelteMap<string, UnitLink>();
  points = $state<Point[] | null>(null);
  meta = $state<AnalysisMeta | null>(null);
  partial = $state(false);
  summary = $state<SummaryFile | null>(null);
  /** 手動改的類別存好了幾次：發佈的狀態要重新問 */
  overridesSaved = $state(0);

  #host: ResultsHost;
  // 失敗不顯示（下次改會再送全部）
  #corrections: DebouncedSave<unknown>;

  constructor(host: ResultsHost) {
    this.#host = host;
    this.#corrections = new DebouncedSave<unknown>({
      delay: 500,
      send: (runId, body) => host.api('PUT', `/api/runs/${runId}/overrides`, body).catch(() => {}),
      onSent: () => void this.overridesSaved++,
    });
  }

  viewLabels = $derived(withEdits(this.labels, this.edits));
  exchanges = $derived(exchangeView(this.sentences, this.links));
  pointChains = $derived(pointChains(this.points ?? [], this.exchanges));
  unitPoints = $derived(pointsOf(this.points ?? []));
  exploreUnits = $derived(this.sentences.filter((s) => s.speaker !== 'trimmed'));
  unitsById = $derived(new Map(this.exploreUnits.map((s) => [s.id, s])));
  labelsComplete = $derived.by(() => {
    const ids = new Set(this.#host.candidates().map((c) => c.id));
    return this.labels.size > 0 && this.sentences.filter((s) => ids.has(s.speaker)).every((s) => this.labels.has(s.id));
  });
  summaryStale = $derived.by(() =>
    staleCandidates(
      this.summary,
      policyInputs({
        sentences: this.sentences,
        labels: this.viewLabels,
        overrides: this.overrides,
        candidates: this.#host.candidates(),
      }),
    ),
  );

  eff = (id: string): string | undefined => this.overrides.get(id) ?? this.labels.get(id)?.function;

  /** 單位從讀到的檔案重建（和伺服器分類時同一支），不從畫面上現在的講者狀態算 */
  apply(g: SavedRun): void {
    const { transcript, speakers, analysis: a } = g;
    if (!transcript || !speakers || !a) return;
    this.labels.clear();
    for (const [k, v] of a.labels) this.labels.set(k, v);
    this.overrides.clear();
    for (const [k, v] of a.overrides) this.overrides.set(k, v);
    this.edits.clear();
    for (const [k, v] of Object.entries(a.edits)) this.edits.set(k, v);
    this.links.clear();
    for (const [k, v] of a.links) this.links.set(k, v);
    this.points = a.points ?? null;
    this.meta = a.meta;
    this.partial = !a.complete;
    this.groups = a.groups;
    this.sentences = unitsAsAnalysed({ transcript, speakers, analysis: a });
  }

  clear(): void {
    this.#corrections.cancel();
    this.summary = null;
    this.partial = false;
    this.sentences = [];
    this.groups = null;
    this.labels.clear();
    this.overrides.clear();
    this.edits.clear();
    this.links.clear();
    this.points = null;
    this.meta = null;
  }

  dropExchanges(): void {
    this.links.clear();
    this.points = null;
  }

  setOverride(id: string, fn: string): void {
    if (fn === this.labels.get(id)?.function) this.overrides.delete(id);
    else this.overrides.set(id, fn);
    this.#queue();
  }

  setEdit(id: string, patch: LabelEdit): void {
    const edit = trimEdit({ ...this.edits.get(id), ...patch }, this.labels.get(id));
    if (edit) this.edits.set(id, edit);
    else this.edits.delete(id);
    this.#queue();
  }

  flushOverrides(): Promise<void> {
    return this.#corrections.flush();
  }

  #queue(): void {
    const runId = this.#host.runId();
    if (runId && this.labels.size)
      this.#corrections.schedule(runId, {
        overrides: [...this.overrides.entries()],
        edits: Object.fromEntries(this.edits),
      });
  }
}
