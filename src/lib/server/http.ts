// API 路由共用：讀 JSON 內容、把結果或錯誤變成回應（狀態碼和 { error } 的格式和原本的伺服器一樣）。
import { json } from '@sveltejs/kit';
import { RunError } from './runs.ts';

export const badBody = (message: string) => new RunError(message, 400);

// 請求的 JSON 內容；沒有內容就是 undefined（和原本一樣，呼叫端自己檢查欄位）。不是 JSON 就是 400
export async function readBody(request: Request): Promise<any> {
  // eslint-disable-line @typescript-eslint/no-explicit-any
  const text = await request.text();
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw badBody('請求內容不是正確的 JSON');
  }
}

const statusOf = (e: unknown) => {
  const s = (e as { status?: number })?.status;
  return s && s < 600 ? s : 500;
};

// fn 的結果用 okStatus 回傳；丟出的錯誤用它的 status（沒有就是 500）回傳 { error }。預期之外的錯誤（不是 RunError）印出來
export async function respond(
  fn: () => unknown,
  { okStatus = 200, logAll = false }: { okStatus?: number; logAll?: boolean } = {},
): Promise<Response> {
  try {
    return json(await fn(), { status: okStatus });
  } catch (e) {
    if (logAll || !(e instanceof RunError)) console.error(e);
    return json({ error: (e as Error).message }, { status: statusOf(e) });
  }
}
