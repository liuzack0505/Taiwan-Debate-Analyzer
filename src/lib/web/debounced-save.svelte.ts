// 延後的存檔：使用者一直改，只送最後一次（等 delay 毫秒沒有再改才送）。講者的存檔和使用者的修正都用這一個。
// 要依存好的結果做事之前 flush（馬上送）；內容作廢了 cancel（排隊中的不再送，計時器也停掉）
export interface DebouncedSaveOptions<B> {
  delay: number;
  send: (runId: string, body: B) => Promise<void>;
  /** 送好了。latest：之後沒有再排新的存檔（「已儲存」只在這時候顯示）；flushed：是 flush 送的，不是計時器 */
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

  /** 有排隊中、還沒送的內容 */
  get pending(): boolean {
    return this.#pending !== null;
  }

  /** 排一次存檔：重新計時，最後一次的內容為準 */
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

  /** 排隊中的內容現在就送（伺服器要用最新存的結果做事）；沒有就什麼都不做 */
  async flush(): Promise<void> {
    this.#clearTimer();
    const p = this.#pending;
    this.#pending = null;
    if (!p) return;
    await this.#o.send(p.runId, p.body);
    this.#o.onSent?.(true, true);
  }

  /** 內容作廢了：排隊中的不送 */
  cancel(): void {
    this.#clearTimer();
    this.#pending = null;
  }

  #clearTimer(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
  }
}
