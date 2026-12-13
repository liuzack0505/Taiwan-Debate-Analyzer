import { moveCandidate, nextNumber } from '#lib/rule/candidates.ts';
import type { Section } from '#lib/rule/exchanges.ts';
import type { SavedRun } from '#lib/rule/saved-run.ts';
import {
  markTrimmed,
  MOD,
  moveTurnPoint,
  placeTurnPoint,
  removeTurnPoint,
  segmentsFromMarks,
  speakersFromMarks,
} from '#lib/rule/segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Candidate, Mark, Segment } from '#lib/definition/type/speaker.ts';
import { DebouncedSave } from '../../../debounced-save.svelte.ts';
import { splitStatus, type SplitState } from '../../../step-info.ts';
import type { Api } from '../../../step-job.svelte.ts';

export interface AssignmentHost {
  api: Api;
  runId: () => string | null;
  generation: () => number;
  busyExcept: (stage: 'speakers' | null) => string | null;
  hasAnalysis: () => boolean;
  applyRun: (run: { id: string; stages: unknown }) => void;
  clearResults: () => void;
  localStage: (stage: string, status: string, error?: string) => void;
  loadRuns: () => void;
  videoId: () => string | undefined;
}

const cleanCandidate = (c: Candidate): Candidate => ({ id: c.id, number: c.number ?? null, name: c.name });

export class Assignment {
  rawCues = $state<Cue[]>([]);
  cues = $state<Cue[]>([]);
  candidates = $state<Candidate[]>([]);
  moderator = $state<string | null>(null);
  segments = $state<Segment[]>([]);
  turnMarks = $state<Mark[]>([]);
  speakers = $state<string[]>([]);
  sections = $state<Section[] | null>(null);
  warning = $state<string | null>(null);
  split = $state<SplitState>({ state: 'idle', error: '' });
  splitText = $state('');
  fixedSpeakers = $state<string[] | null>(null);
  saveStatus = $state('');
  saveError = $state(false);
  editConfirm = $state(false);
  suggesting = $state(false);
  rediscovering = $state(false);

  #host: AssignmentHost;
  #save: DebouncedSave<unknown>;
  #splitTimer: ReturnType<typeof setInterval> | null = null;
  #pendingEdit: (() => void) | null = null;
  #suggestAbort: AbortController | null = null;

  constructor(host: AssignmentHost) {
    this.#host = host;
    this.#save = new DebouncedSave<unknown>({
      delay: 600,
      send: async (runId, body) => {
        const r = await host.api('PUT', `/api/runs/${runId}/speakers`, body);
        if (r?.run) host.applyRun(r.run);
        return r;
      },
      onSent: (latest, flushed) => {
        if (flushed) return;
        if (latest) this.setSaveStatus('已儲存');
        host.loadRuns();
      },
      onError: (e) => this.setSaveStatus(`儲存失敗：${e.message}`, true),
    });
  }

  canEdit = $derived.by(() => this.split.state === 'ok' && !this.fixedSpeakers && Boolean(this.#host.runId()));
  splitStatus = $derived(
    splitStatus({
      split: this.split,
      splitText: this.splitText,
      fixed: Boolean(this.fixedSpeakers),
      warning: this.warning,
      candidates: this.candidates.length,
    }),
  );
  unknownMarks = $derived(this.turnMarks.filter((m) => m.unknown).length);

  /** 略過的 cue 一律當成 'trimmed'，不是候選人，所以不會被送去分類 */
  analysisSpeakers = (): string[] => this.speakers.map((sp, i) => (this.cues[i]?.trimmed ? 'trimmed' : sp));

  load(g: SavedRun): void {
    this.stop();
    this.saveStatus = '';
    this.editConfirm = false;
    this.#pendingEdit = null;
    const { run, transcript, speakers } = g;
    if (!transcript) {
      this.clear();
      this.candidates = (run.candidates ?? []).map(cleanCandidate); // 轉錄進行中，第 1 步的候選人卡片還在（不能改）
      this.moderator = run.moderator ?? null;
      return;
    }
    this.rawCues = transcript.cues;
    this.cues = transcript.cues;
    this.fixedSpeakers = run.source.kind === 'sample' && speakers ? speakers.speakers : null;
    this.warning = null;
    if (speakers) {
      this.candidates = speakers.candidates.map(cleanCandidate);
      this.moderator = speakers.moderator ?? null;
      this.segments = speakers.segments || [];
      this.speakers = speakers.speakers;
      this.turnMarks = this.fixedSpeakers ? [] : speakers.marks;
      this.sections = speakers.sections ?? null;
      this.cues = markTrimmed(this.rawCues, this.segments);
      this.split = { state: 'ok', error: '' };
    } else {
      this.candidates = [];
      this.turnMarks = [];
      this.sections = null;
      this.moderator = null;
      this.segments = [];
      this.speakers = new Array(this.cues.length).fill(MOD);
      this.split = { state: 'idle', error: '' };
    }
  }

  clear(): void {
    this.rawCues = this.cues = [];
    this.candidates = [];
    this.moderator = null;
    this.segments = [];
    this.turnMarks = [];
    this.speakers = [];
    this.sections = null;
    this.warning = null;
    this.split = { state: 'idle', error: '' };
    this.splitText = '';
    this.fixedSpeakers = null;
  }

  dropTranscript(): void {
    this.rawCues = this.cues = [];
    this.turnMarks = [];
    this.segments = [];
    this.speakers = [];
    this.warning = null;
    this.split = { state: 'idle', error: '' };
  }

  /** 換了一筆或離開：請求在伺服器做完、存進原本那筆 */
  stop(): void {
    if (this.#splitTimer) clearInterval(this.#splitTimer);
    this.#splitTimer = null;
    this.#suggestAbort = null;
    this.suggesting = false;
  }

  /** 資料來源永遠是 turnMarks */
  applyTurnMarks(): void {
    this.speakers = speakersFromMarks(this.turnMarks, this.rawCues.length);
    this.segments = segmentsFromMarks(this.turnMarks, this.candidates, this.rawCues);
    this.cues = markTrimmed(this.rawCues, this.segments);
  }
  labelAt(i: number): string {
    let sp = MOD;
    for (const m of this.turnMarks) {
      if (m.cue > i) break;
      sp = m.speaker;
    }
    return sp;
  }
  setSaveStatus(text: string, error = false): void {
    this.saveStatus = text;
    this.saveError = error;
  }

  edit(change: () => void, { flagsOnly = false }: { flagsOnly?: boolean } = {}): void {
    if (!this.canEdit) return;
    const busy = this.#host.busyExcept('speakers');
    if (busy) return this.setSaveStatus(busyNote(busy), true);
    const hasAnalysis = this.#host.hasAnalysis();
    const go = () => {
      change();
      this.applyTurnMarks();
      if (hasAnalysis && !flagsOnly) this.#host.clearResults();
      this.scheduleSave();
    };
    if (hasAnalysis && !flagsOnly) {
      this.#pendingEdit = go;
      this.editConfirm = true;
    } else go();
  }
  confirmEdit(): void {
    this.editConfirm = false;
    const go = this.#pendingEdit;
    this.#pendingEdit = null;
    go?.();
  }
  cancelEdit(): void {
    this.editConfirm = false;
    this.#pendingEdit = null;
  }

  scheduleSave(): void {
    const body = {
      candidates: this.candidates.map(({ id, number, name }) => ({ id, number, name })),
      marks: $state.snapshot(this.turnMarks),
      ...(this.sections ? { sections: $state.snapshot(this.sections) } : {}),
    };
    this.setSaveStatus('儲存中…');
    this.#save.schedule(this.#host.runId()!, body);
  }
  flushSave(): Promise<void> {
    return this.#save.flush();
  }

  /** 只改種類不會讓分析作廢（單位、分類和交鋒都不看段落），也不用先確認 */
  setSections(sections: Section[]): void {
    this.edit(() => (this.sections = sections), { flagsOnly: true });
  }
  setMark(i: number, speaker: string): void {
    if (placeTurnPoint(this.turnMarks, this.rawCues.length, i, speaker) === this.turnMarks) return;
    this.edit(() => (this.turnMarks = placeTurnPoint(this.turnMarks, this.rawCues.length, i, speaker)));
  }
  removeMark(i: number): void {
    this.edit(() => (this.turnMarks = removeTurnPoint(this.turnMarks, i)));
  }
  moveMark(from: number, to: number): void {
    this.edit(() => (this.turnMarks = moveTurnPoint(this.turnMarks, this.rawCues.length, from, to)));
  }

  saveCandidate(id: string | null, name: string, number: number | null): void {
    this.edit(() => {
      if (id) this.candidates = this.candidates.map((c) => (c.id === id ? { ...c, name, number } : c));
      else {
        const next = Math.max(0, ...this.candidates.map((c) => Number(/^c(\d+)$/.exec(c.id)?.[1]) || 0)) + 1;
        this.candidates = [
          ...this.candidates,
          { id: `c${next}`, number: number ?? nextNumber(this.candidates.map((c) => c.number)), name },
        ];
      }
    });
  }
  moveCandidate(from: number, to: number): void {
    this.edit(() => (this.candidates = moveCandidate(this.candidates, from, to)));
  }
  deleteCandidate(id: string): void {
    this.edit(() => {
      this.candidates = this.candidates.filter((c) => c.id !== id);
      this.turnMarks = this.turnMarks.map((m) => (m.speaker === id ? { cue: m.cue, speaker: MOD } : m));
    });
  }

  async runSplit({ keepCandidates = false }: { keepCandidates?: boolean } = {}): Promise<void> {
    const token = this.#host.generation();
    if (this.#splitTimer) clearInterval(this.#splitTimer);
    this.#save.cancel(); // 換人點全部重來：排隊中的舊換人點不能之後再送出去
    // 沒有金鑰也照常呼叫：伺服器會完成這一步，只是候選人是空的，使用者自己加
    this.split = { state: 'running', error: '' };
    this.#host.localStage('speakers', 'running');
    this.turnMarks = [];
    if (!keepCandidates) this.candidates = [];
    this.warning = null;
    this.applyTurnMarks();
    this.#host.clearResults();
    const t0 = Date.now();
    const tickText = () =>
      (this.splitText = `正在從影片資訊找出候選人（已等待 ${Math.round((Date.now() - t0) / 1000)} 秒）`);
    tickText();
    const timer = setInterval(tickText, 1000);
    this.#splitTimer = timer;
    const runId = this.#host.runId();
    const ac = new AbortController();
    this.#suggestAbort = ac;
    try {
      const r = await this.#host.api(
        'POST',
        '/api/speakers',
        { runId, videoId: this.#host.videoId(), cues: this.rawCues.map(({ text, start }) => ({ text, start })) },
        ac.signal,
      );
      if (token !== this.#host.generation()) return;
      this.candidates = r.candidates.map(cleanCandidate);
      this.moderator = r.moderator ?? null;
      this.turnMarks = r.marks || [];
      this.warning = r.warning || null;
      this.applyTurnMarks();
      this.split = { state: 'ok', error: '' };
    } catch (e) {
      if (token !== this.#host.generation()) return;
      if (ac.signal.aborted) {
        this.split = { state: 'idle', error: '' };
        this.#host.localStage('speakers', 'pending');
        this.splitText = '已取消';
      } else {
        this.split = { state: 'error', error: `找候選人失敗：${(e as Error).message}` };
        this.#host.localStage('speakers', 'failed', (e as Error).message);
      }
    } finally {
      clearInterval(timer);
      if (this.#suggestAbort === ac) this.#suggestAbort = null;
    }
    this.#host.loadRuns();
  }

  async suggest(): Promise<void> {
    const token = this.#host.generation();
    const runId = this.#host.runId();
    await this.flushSave();
    const ac = new AbortController();
    this.#suggestAbort = ac;
    this.suggesting = true;
    this.setSaveStatus('講者模型建議中…');
    try {
      const r = await this.#host.api('POST', `/api/runs/${runId}/speakers/suggest`, undefined, ac.signal);
      if (token !== this.#host.generation()) return;
      this.turnMarks = r.speakers.marks;
      this.sections = r.speakers.sections ?? null;
      this.applyTurnMarks();
      // 建議可能只改了段落種類：伺服器沒有讓分析作廢就留著（applyRun 跟著伺服器）
      this.#host.applyRun(r.run);
      this.setSaveStatus(r.suggested ? `已加入 ${r.suggested} 個建議` : '這份逐字稿沒有說話者辨識的結果，所以沒有建議');
    } catch (err) {
      if (token !== this.#host.generation()) return;
      if (ac.signal.aborted) this.setSaveStatus('已取消，換人點沒有改');
      else this.setSaveStatus(`產生建議失敗：${(err as Error).message}`, true);
    } finally {
      if (this.#suggestAbort === ac) this.#suggestAbort = null;
      if (token === this.#host.generation()) this.suggesting = false;
    }
  }

  cancelSuggest(): void {
    const runId = this.#host.runId();
    if (!this.#suggestAbort || !runId) return;
    void this.#host.api('POST', `/api/runs/${runId}/speakers/cancel`).catch(() => {});
    this.#suggestAbort.abort();
  }

  rediscover(): void {
    if (!this.canEdit) return;
    const busy = this.#host.busyExcept('speakers');
    if (busy) return this.setSaveStatus(busyNote(busy), true);
    const hasAnalysis = this.#host.hasAnalysis();
    const go = async () => {
      const runId = this.#host.runId();
      this.rediscovering = true;
      this.setSaveStatus('重新找候選人中…（影片標題、說明和逐字稿開頭會送到 OpenRouter）');
      try {
        await this.flushSave();
        const r = await this.#host.api('POST', `/api/runs/${runId}/speakers/rediscover`);
        if (this.#host.runId() !== runId) return;
        const before = JSON.stringify([this.candidates, this.turnMarks]);
        this.candidates = r.speakers.candidates.map(cleanCandidate);
        this.moderator = r.speakers.moderator ?? null;
        this.turnMarks = r.speakers.marks;
        this.sections = r.speakers.sections ?? null;
        this.applyTurnMarks();
        this.#host.applyRun(r.run);
        const changed = before !== JSON.stringify([this.candidates, this.turnMarks]);
        this.setSaveStatus(
          !changed
            ? '沒有找到新的候選人，也沒有新的建議'
            : `已加入 ${r.addedCandidates} 位候選人；目前有 ${r.suggested} 個建議換人點${r.skippedCandidates ? `（還有 ${r.skippedCandidates} 位放不下，最多 12 位）` : ''}`,
        );
      } catch (err) {
        this.setSaveStatus(`重新找候選人失敗：${(err as Error).message}`, true);
      } finally {
        this.rediscovering = false;
      }
    };
    if (hasAnalysis) {
      this.#pendingEdit = () => void go();
      this.editConfirm = true;
    } else void go();
  }
}

const busyNote = (label: string) => `「${label}」進行中，請先取消`;
