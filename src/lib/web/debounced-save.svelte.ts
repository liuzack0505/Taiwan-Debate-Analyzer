export interface DebouncedSaveOptions<B> {
  delay: number;
  send: (runId: string, body: B) => Promise<void>;
  onSent?: (latest: boolean, flushed: boolean) => void;
  /** 計時器送的那一次失敗了（flush 的失敗丟給呼叫的人） */
  onError?: (e: Error) => void;
}

export class DebouncedSave<B> {
  #o: DebouncedSaveOptions<B>;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #pending: { runId: string; body: B } | null = null;
  #seq = 0;

  constructor(options: DebouncedSaveOptions<B>) {
    this.#o = options;
  }

  get pending(): boolean {
    return this.#pending !== null;
  }

  schedule(runId: string, body: B): void {
    this.#clearTimer();
    const seq = ++this.#seq;
    this.#pending = { runId, body };
    this.#timer = setTimeout(async () => {
      this.#timer = null;
      const p = this.#pending;
      this.#pending = null;
      if (!p) return;
      try {
        await this.#o.send(p.runId, p.body);
        this.#o.onSent?.(seq === this.#seq, false);
      } catch (e) {
        this.#o.onError?.(e as Error);
      }
    }, this.#o.delay);
  }

  async flush(): Promise<void> {
    this.#clearTimer();
    const p = this.#pending;
    this.#pending = null;
    if (!p) return;
    await this.#o.send(p.runId, p.body);
    this.#o.onSent?.(true, true);
  }

  cancel(): void {
    this.#clearTimer();
    this.#pending = null;
  }

  #clearTimer(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
  }
}
