import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { settingKey } from '#lib/server/settings.ts';

// 「測試連線」：用 OpenRouter 查金鑰資訊的請求（不花錢）檢查金鑰。有打新的金鑰就測新的，沒有就測存好的。
// 結果：ok（已連線）、invalid（金鑰無效）、unreachable（連不上）。金鑰不會出現在回應裡
const endpoint = () => process.env.OPENROUTER_KEY_ENDPOINT || 'https://openrouter.ai/api/v1/key';

export const POST: RequestHandler = ({ request }) =>
  respond(async () => {
    const b = (await readBody(request)) || {};
    const key = (typeof b.key === 'string' && b.key.trim()) || settingKey('OPENROUTER_API_KEY');
    const at = new Date().toISOString();
    if (!key) return { state: 'invalid', at, message: '還沒有金鑰' };
    try {
      const r = await fetch(endpoint(), {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) return { state: 'ok', at };
      if (r.status === 401 || r.status === 403) return { state: 'invalid', at };
      return { state: 'unreachable', at, message: `OpenRouter 回傳 ${r.status}` };
    } catch (e) {
      return { state: 'unreachable', at, message: (e as Error).message };
    }
  });
