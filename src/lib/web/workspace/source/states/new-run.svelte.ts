import { goto } from '$app/navigation';
import { fillNumbers } from '#lib/rule/candidates.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Api } from '../../../step-job.svelte.ts';

export interface NewRunHost {
  api: Api;
  nextGeneration: () => number;
  generation: () => number;
  reference: () => string;
  loadRuns: () => Promise<void>;
  started: () => void;
  /** 讀好分析清單之後才呼叫（伺服器的清單裡後面的步驟還是做完的，要在讀完之後才標） */
  transcribing: (runId: string) => void;
}

export type PreCandidates = { url: string; rows: { name: string; number: number | string }[]; moderator: string };

export class NewRun {
  url = $state('');
  newTitle = $state<string | null>(null);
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

  /** 同一個網址已經在找或找好了就不重找（開發時 effect 會跑兩次） */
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
      if (token !== this.#host.generation()) return;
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

  preCandidates(): { name: string; number: number | null }[] {
    return (this.pre?.rows ?? [])
      .map((r) => ({
        name: String(r.name).trim(),
        number: r.number === '' || r.number == null ? null : Number(r.number),
      }))
      .filter((r) => r.name);
  }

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

  /** 自帶的講者 c1、c2… 對應候選人清單的第 1、2… 位 */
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
