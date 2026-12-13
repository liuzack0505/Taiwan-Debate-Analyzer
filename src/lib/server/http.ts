import { json } from '@sveltejs/kit';
import { RunError } from './runs.ts';

export const badBody = (message: string) => new RunError(message, 400);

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
