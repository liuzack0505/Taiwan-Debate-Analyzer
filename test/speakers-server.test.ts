import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import type { Cue } from '#lib/definition/type/cue.ts';
import { startApp, type RunningApp } from './helpers/app.ts';

const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as {
  cues: Cue[];
  candidates: { name: string; number?: number | null }[];
};
// 範例資料的候選人：假的模型在「找候選人」時回這份名單；truth 用 c1..c3，順序同這裡
const cands = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, ...c }));

// 假的 OpenRouter：只剩「找候選人」的提示詞；mode 可切換成壞回應或 429
let mode = 'good';
let hits = 0;
const discoveryReplies: string[] = [];
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    hits++;
    if (mode === 'rate-limit' && hits <= 2) return res.writeHead(429).end('slow down');
    if (mode === 'garbage') return res.end(JSON.stringify({ choices: [{ message: { content: 'sorry, no json' } }] }));
    const messages = JSON.parse(body).messages;
    assert.match(messages[0].content, /找出「候選人是誰」/, '只有找候選人會呼叫模型，不會再有切分講者的呼叫');
    discoveryReplies.push(messages.at(-1).content);
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                candidates: cands.map((c) => ({ name: c.name, number: c.number })),
                moderator: null,
              }),
            },
          },
        ],
      }),
    );
  });
});

let app: RunningApp;
let noKeyApp: RunningApp;
let base: string;
let noKeyBase: string;

before(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  const fakeUrl = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/chat/completions`;
  app = await startApp({ OPENROUTER_API_KEY: 'test', OPENROUTER_ENDPOINT: fakeUrl, OPENROUTER_MODEL: 'fake/model' });
  noKeyApp = await startApp({ OPENROUTER_API_KEY: '' });
  base = app.url;
  noKeyBase = noKeyApp.url;
});
after(async () => {
  await app?.stop();
  await noKeyApp?.stop();
  fake.close();
});

// 一般的 JSON 回應（不再有串流）
const post = (url: string, body: unknown) =>
  fetch(`${url}/api/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const result = async (res: Response) => {
  assert.equal(res.status, 200);
  return res.json();
};
// 逐字稿的最後一段裡「林志明」被聽錯成「林志民」：現在不會再被校正（名字校正已移除）
const payload = {
  cues: sample.cues.map(({ text, start }, i) => ({
    text: i === sample.cues.length - 2 ? `${text}林志民` : text,
    start,
  })),
  candidates: [{ id: 'cX', name: '不該被採用' }], // 舊用戶端還會送 candidates：一律忽略
};

test('candidates are found by the server and everything starts as the host: no marks, no model split', async () => {
  mode = 'good';
  discoveryReplies.length = 0;
  const r = await result(await post(base, { ...payload, candidates: [{ id: 'zzz', name: '被忽略的人' }] })); // 請求裡的 candidates 一律忽略
  assert.deepEqual(
    r.candidates.map((c: { name: string }) => c.name),
    cands.map((c) => c.name),
  );
  assert.deepEqual(
    r.candidates.map((c: { id: string }) => c.id),
    ['c1', 'c2', 'c3'],
  );
  assert.equal(r.tier, 2); // 沒有 videoId → 沒有標題和說明 → 看逐字稿開頭
  assert.match(discoveryReplies[0], /逐字稿開頭/);
  assert.equal(r.warning, null);
  assert.deepEqual(r.marks, []);
  assert.equal(r.speakers.length, sample.cues.length);
  assert.ok(r.speakers.every((x: string) => x === 'mod'));
  assert.deepEqual(
    r.segments.map((g: { state: number; speaker: string; from: number; to: number; trimmed: boolean }) => [
      g.state,
      g.speaker,
      g.from,
      g.to,
      g.trimmed,
    ]),
    [[1, 'host', 0, sample.cues.length - 1, false]],
  );
  assert.equal(r.trimmedSeconds, 0);
});

test('a missing key does not block: the step completes with no candidates and says why', async () => {
  const r = await result(await post(noKeyBase, payload));
  assert.deepEqual(r.candidates, []);
  assert.match(r.warning, /OPENROUTER_API_KEY/);
  assert.equal(r.speakers.length, sample.cues.length);
});

test('malformed model output on every attempt completes with no candidates and a warning', async () => {
  mode = 'garbage';
  const r = await result(await post(base, payload));
  assert.deepEqual(r.candidates, []);
  assert.match(r.warning, /無法使用/);
});

test('bad input is rejected with 400', async () => {
  const r = await post(base, { cues: [] });
  assert.equal(r.status, 400);
  const r2 = await post(base, { cues: [{ text: 'x' }] });
  assert.equal(r2.status, 400);
});

test('no candidate anywhere in the text completes with no candidates and a warning', async () => {
  mode = 'good';
  const r = await result(
    await post(base, {
      cues: [
        { text: '今天天氣很好', start: 0 },
        { text: '大家早安', start: 4 },
      ],
    }),
  );
  assert.deepEqual(r.candidates, []);
  assert.match(r.warning, /找不到候選人/);
});

test('a rate-limited upstream is retried and the candidates are still found', { timeout: 30000 }, async () => {
  mode = 'rate-limit';
  hits = 0;
  const r = await result(await post(base, payload));
  assert.equal(r.candidates.length, 3);
  assert.ok(hits >= 3);
});

test('a full transcript of 6,000 cues is accepted (request bodies up to 8 MB)', async () => {
  mode = 'good';
  // 每段約 1,300 位元組（中文一個字 3 位元組）：6,000 段約 7.5 MB
  const long = Array.from({ length: 6000 }, (_, i) => ({
    text: `第${i}段` + '政見發表會逐句分析'.repeat(48),
    start: i * 2,
  }));
  const body = JSON.stringify({ cues: long });
  const bytes = Buffer.byteLength(body);
  assert.ok(bytes > 7 * 1024 * 1024 && bytes < 8 * 1024 * 1024, `body is ${bytes} bytes`);
  const r = await fetch(`${noKeyBase}/api/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).speakers.length, 6000);
  // 超過 8 MB 的請求被拒絕
  const huge = JSON.stringify({ cues: long.map((c) => ({ ...c, text: c.text + c.text.slice(0, 200) })) });
  assert.ok(Buffer.byteLength(huge) > 8 * 1024 * 1024);
  const r2 = await fetch(`${noKeyBase}/api/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: huge,
  });
  assert.equal(r2.status, 413);
});
