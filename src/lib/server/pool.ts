// warmFirst：第一件先單獨做（讓提示進模型的快取），做完才同時做其他的。
// 一件失敗：等每一件都結束才丟出第一個錯誤，所以失敗之後不會還有請求在花錢、也不會還有人在寫檔。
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
