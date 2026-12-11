// 一份分析在網頁上的結果：單位、模型的標記、使用者改的類別和細節、連線、討論點、政見摘要，和從它們算出來的樣子
// （改過之後的標記、交鋒、討論點的鏈、探索頁的單位）。使用者的修正 0.5 秒後才存，分析作廢時排隊中的不送。
// 政見摘要也在這裡：它一定和分析一起清掉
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
  /** 現在開著的分析（修正存到這一筆） */
  runId: () => string | null;
  /** 現在的候選人（摘要是否過時、分類是否做完都只看候選人的單位） */
  candidates: () => Candidate[];
}

export class Results {
  /** 這份分析的單位（含略過的內容，speaker 是 'trimmed'；編號是位置） */
  sentences = $state<Sentence[]>([]);
  /** 每個單位開頭的 cue 編號（還沒有分析是 null） */
  groups = $state<number[] | null>(null);
  labels = new SvelteMap<string, Label>();
  overrides = new SvelteMap<string, string>();
  /** 使用者改的細節，模型原本的判斷在 labels */
  edits = new SvelteMap<string, LabelEdit>();
  /** 每個單位的連線（唯讀） */
  links = new SvelteMap<string, UnitLink>();
  /** 討論點（null 是這份分析沒有整理過） */
  points = $state<Point[] | null>(null);
  meta = $state<AnalysisMeta | null>(null);
  /** 只有部分結果（取消、失敗或被中斷） */
  partial = $state(false);
  summary = $state<SummaryFile | null>(null);
  /** 手動改的類別存好了幾次：發佈的狀態要重新問 */
  overridesSaved = $state(0);

  #host: ResultsHost;
  // 手動改的類別和細節：0.5 秒後才存；失敗不顯示（下次改會再送全部）
  #corrections: DebouncedSave<unknown>;

  constructor(host: ResultsHost) {
    this.#host = host;
    this.#corrections = new DebouncedSave<unknown>({
      delay: 500,
      send: (runId, body) => host.api('PUT', `/api/runs/${runId}/overrides`, body).catch(() => {}),
      onSent: () => void this.overridesSaved++,
    });
  }

  /** 改過細節之後的標記：統計、攻擊面板、摘要、下載都用這個 */
  viewLabels = $derived(withEdits(this.labels, this.edits));
  /** 交鋒：從連線算（誰回應誰、攻擊的回應、討論線） */
  exchanges = $derived(exchangeView(this.sentences, this.links));
  /** 每個討論點當成一條鏈（有標題；回應和反應接在它指到的單位下面） */
  pointChains = $derived(pointChains(this.points ?? [], this.exchanges));
  /** 單位 → 它在哪些討論點 */
  unitPoints = $derived(pointsOf(this.points ?? []));
  /** 探索頁、統計和討論點的單位：略過的內容不放（和公開網站一樣；編號照舊是分析裡的位置） */
  exploreUnits = $derived(this.sentences.filter((s) => s.speaker !== 'trimmed'));
  unitsById = $derived(new Map(this.exploreUnits.map((s) => [s.id, s])));
  /** 每個候選人的單位都有分類了（取消在回應的階段時也是） */
  labelsComplete = $derived.by(() => {
    const ids = new Set(this.#host.candidates().map((c) => c.id));
    return this.labels.size > 0 && this.sentences.filter((s) => ids.has(s.speaker)).every((s) => this.labels.has(s.id));
  });
  /** 現在會送出的句子和做摘要時不一樣的候選人（手動改了類別）：摘要可能過時 */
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

  /** 有效類別：使用者改的優先，不然是模型的 */
  eff = (id: string): string | undefined => this.overrides.get(id) ?? this.labels.get(id)?.function;

  /** 套用讀到的一份分析。單位從讀到的檔案重建（和伺服器分類時同一支），不從畫面上現在的講者狀態算 */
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

  /** 分析作廢了：全部清掉，排隊中的修正也不送 */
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

  /** 只重做交鋒：伺服器已經拿掉舊的連線和討論點，畫面也不再顯示 */
  dropExchanges(): void {
    this.links.clear();
    this.points = null;
  }

  /** 改一個單位的類別；改回模型的就不留 */
  setOverride(id: string, fn: string): void {
    if (fn === this.labels.get(id)?.function) this.overrides.delete(id);
    else this.overrides.set(id, fn);
    this.#queue();
  }

  /** 改一個單位的細節：只留下和模型不一樣的欄位，改回模型的值就不留 */
  setEdit(id: string, patch: LabelEdit): void {
    const edit = trimEdit({ ...this.edits.get(id), ...patch }, this.labels.get(id));
    if (edit) this.edits.set(id, edit);
    else this.edits.delete(id);
    this.#queue();
  }

  /** 手動改的類別 0.5 秒後才存；要依它做事（例如政見摘要）之前先立刻存好 */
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
