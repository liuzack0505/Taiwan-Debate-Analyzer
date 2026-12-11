// 同時做很多件事（送很多個請求）的工作池：每一步的工作只給「一件怎麼做」，同時幾件、先送一件、失敗和取消的規則都在這裡。
// 規則：
// - 最多 concurrency 件同時做；結果依 items 的順序回傳。
// - warmFirst：第一件先單獨做（讓提示進模型的快取），做完才同時做其他的。
// - 一件失敗（丟出任何錯誤，包括 stage-jobs 的 JobStopped）：不再開始新的，正在做的那幾件的 signal 中止；
//   等每一件都結束才丟出第一個錯誤，所以失敗之後不會還有請求在花錢、也不會還有人在寫檔。
// - 外面的 signal 中止：一樣停下來，等每一件結束，丟出中止的原因。
export interface PoolOptions {
  concurrency: number;
  warmFirst?: boolean;
  signal?: AbortSignal;
}

export async function pool<T, R>(
  items: readonly T[],
  { concurrency, warmFirst = false, signal }: PoolOptions,
  fn: (item: T, signal: AbortSignal, index: number) => Promise<R>,
): Promise<R[]> {
  signal?.throwIfAborted();
  const out: R[] = new Array(items.length);
  if (!items.length) return out;
  const stop = new AbortController();
  const onAbort = () => stop.abort(signal!.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  let failure: { error: unknown } | null = null;
  const one = async (i: number) => {
    try {
      out[i] = await fn(items[i], stop.signal, i);
    } catch (error) {
      failure ??= { error };
      stop.abort(error);
    }
  };
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stop.signal.aborted) await one(next++);
  };
  try {
    if (warmFirst) await one(next++);
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length - next) }, worker));
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
  signal?.throwIfAborted();
  if (failure) throw (failure as { error: unknown }).error;
  return out;
}
