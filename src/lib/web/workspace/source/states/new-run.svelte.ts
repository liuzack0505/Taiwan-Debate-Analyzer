// 新分析頁（/new?url=）和第 1 步的開始轉錄：影片網址、自動找的候選人（使用者可以改）、狀態文字、
// 開始轉錄（伺服器馬上回傳這筆的編號，轉錄在背景做）和範例資料。還沒按開始轉錄就沒有紀錄
import { goto } from '$app/navigation';
import { fillNumbers } from '#lib/rule/candidates.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Api } from '../../../step-job.svelte.ts';

export interface NewRunHost {
  api: Api;
  /** 開始做別的事：換一個載入編號（舊的回應不再改畫面），回傳新的 */
  nextGeneration: () => number;
  generation: () => number;
  reference: () => string;
  loadRuns: () => Promise<void>;
  /** 伺服器接受了轉錄：換頁之前就顯示「轉錄中」 */
  started: () => void;
  /** 讀好分析清單之後：重做這一筆時清掉舊的結果（伺服器的清單裡後面的步驟還是做完的，要在讀完之後才標）、看著它做完 */
  transcribing: (runId: string) => void;
}

export type PreCandidates = { url: string; rows: { name: string; number: number | string }[]; moderator: string };

export class NewRun {
  url = $state('');
  /** 新分析頁讀到的影片標題（開始轉錄後到分析頁載入前也要留著） */
  newTitle = $state<string | null>(null);
  /** 找到（或使用者改過）的候選人；換了網址就不算數 */
  pre = $state<PreCandidates | null>(null);
  loadStatus = $state('');
  loadError = $state(false);
  finding = $state(false);
  loading = $state(false);

  #host: NewRunHost;
  #lastUrl = '';

  constructor(host: NewRunHost) {
    this.#host = host;
  }

  setStatus(text: string, error = false): void {
    this.loadStatus = text;
    this.loadError = error;
  }

  /** 打開新分析頁：自己開始找候選人。同一個網址已經在找或找好了就不重找（開發時 effect 會跑兩次）；回傳有沒有重新開始 */
  start(url: string): boolean {
    if (this.#lastUrl === url && (this.finding || this.pre)) return false;
    this.#lastUrl = url;
    this.newTitle = null;
    this.setUrl(url);
    this.pre = { url, rows: [], moderator: '' }; // 候選人的編輯區一開始就在（空的），找到了就換成找到的；找不到使用者也能自己加
    void this.findCandidates();
    return true;
  }

  setUrl(url: string): void {
    this.url = url;
    // 換了網址：之前找到的候選人不算數，要重新找
    if (this.pre && this.pre.url !== url.trim()) {
      this.pre = null;
      this.newTitle = null;
      this.loadStatus = '';
    }
  }

  async findCandidates(): Promise<void> {
    const url = this.url.trim();
    if (!url) return this.setStatus('請先貼上 YouTube 影片網址', true);
    const token = this.#host.nextGeneration();
    this.finding = true;
    this.setStatus('正在讀影片的標題和說明，找出候選人…');
    try {
      const r = await this.#host.api('POST', '/api/candidates', { url });
      if (token !== this.#host.generation()) return; // 已經改做別的事：這次的結果不顯示（伺服器照樣做完）
      this.newTitle = r.title ?? null;
      this.pre = {
        url,
        rows: fillNumbers(r.candidates.map((c: Candidate) => ({ name: c.name, number: c.number ?? null }))),
        moderator: r.moderator ?? '',
      };
      this.setStatus(
        r.warning || `找到 ${r.candidates.length} 位候選人${r.moderator ? '和主持人' : ''}，請確認後按「開始轉錄」。`,
      );
    } catch (e) {
      if (token === this.#host.generation()) {
        this.pre ??= { url, rows: [], moderator: '' }; // 找候選人失敗：空的名單加上原因，使用者可以自己加或直接開始
        this.setStatus((e as Error).message, true);
      }
    } finally {
      if (token === this.#host.generation()) this.finding = false;
    }
  }

  /** 確認的候選人清單 → 送出的格式（名字去空白、空的丟掉、號次沒填就是 null） */
  preCandidates(): { name: string; number: number | null }[] {
    return (this.pre?.rows ?? [])
      .map((r) => ({
        name: String(r.name).trim(),
        number: r.number === '' || r.number == null ? null : Number(r.number),
      }))
      .filter((r) => r.name);
  }

  /** 「開始轉錄」 */
  async load(): Promise<void> {
    const url = this.url.trim();
    if (!url) return this.setStatus('請先貼上 YouTube 影片網址', true);
    if (!this.pre) return this.setStatus('請先按「找候選人」，確認候選人之後再開始轉錄', true);
    await this.transcribe({
      url,
      reference: this.#host.reference(),
      candidates: this.preCandidates(),
      moderator: (this.pre.moderator || '').trim(),
    });
  }

  /** 開始轉錄（新的一筆，或重做這一筆的第 1 步）：網頁換到這筆的網址，輪詢進度 */
  async transcribe(body: Record<string, unknown>): Promise<void> {
    this.loading = true;
    this.setStatus('準備中…');
    try {
      const r = await this.#host.api('POST', '/api/transcript', body);
      this.pre = null;
      this.setStatus('');
      this.#host.started();
      await this.#host.loadRuns();
      this.#host.transcribing(r.runId);
      await goto(`/runs/${r.runId}`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.loading = false;
    }
  }

  /** 範例資料：自帶候選人和講者（c1、c2… 對應候選人清單的第 1、2… 位），不需要金鑰 */
  async loadSample(): Promise<void> {
    this.loading = true;
    try {
      const r = await (await fetch('/sample.json')).json();
      const candidates = r.candidates.map((c: Candidate, i: number) => ({
        id: `c${i + 1}`,
        number: c.number ?? null,
        name: c.name,
      }));
      const id = (await this.#host.api('POST', '/api/runs', { source: { kind: 'sample', title: r.title } })).run.id;
      await this.#host.api('PUT', `/api/runs/${id}/transcript`, { title: r.title, cues: r.cues });
      if (r.speakers) await this.#host.api('PUT', `/api/runs/${id}/speakers`, { candidates, speakers: r.speakers });
      this.setStatus(`讀到 ${r.cues.length} 段字幕`);
      await this.#host.loadRuns();
      await goto(`/runs/${id}`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.loading = false;
    }
  }
}
