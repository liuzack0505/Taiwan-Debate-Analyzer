// 「重新建議」用講者模型：假的 OpenRouter 替每個說話段回答講者和種類。使用者標的換人點和選的種類留著；沒有說話者辨識就沒有建議
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';
import type { SpeakersFile } from '#lib/rule/saved-run.ts';
import type { VoiceSegment } from '#lib/definition/type/cue.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-turn-names-')), 'data');
const runs = await import('#lib/server/runs.ts');

// 假的講者模型：依說話段的文字回答（「主持人」開頭是主持人，「賴」是 c2，「侯」是 c1，其他不知道）；種類都是 cross
const requests: string[] = [];
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const { model, messages } = JSON.parse(body);
    requests.push(model);
    if (String(messages[1].content).includes('慢慢說')) await new Promise((r) => setTimeout(r, 1500)); // 給取消的測試：模型很慢
    const asked = String(messages[1].content).split('要判斷的說話段')[1] ?? '';
    const turns = [...asked.matchAll(/^(\d+)\|[^|]*\|[^|]*\|(.*)$/gm)].map(([, n, text]) => ({
      n: Number(n),
      speaker: text.startsWith('主持人') ? 'mod' : text.startsWith('賴') ? 'c2' : text.startsWith('侯') ? 'c1' : null,
      kind: 'cross',
    }));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ turns }) } }] }));
  });
});

let app: RunningApp;
before(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  const url = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/chat/completions`;
  app = await startApp({
    OPENROUTER_API_KEY: 'test',
    OPENROUTER_ENDPOINT: url,
    TYPESAFE_API_KEY: 'test',
    MOCK: undefined,
    OPENROUTER_MODEL: 'fake/turns',
  });
});
after(async () => {
  await app?.stop();
  fake.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = async (method: string, url: string): Promise<{ status: number; json: any }> => {
  const res = await fetch(`${app.url}${url}`, { method, headers: { 'content-type': 'application/json' } });
  return { status: res.status, json: await res.json() };
};
const cues = Array.from({ length: 40 }, (_, i) => ({ start: i * 10, end: i * 10 + 10, text: `第${i}句` }));
const cands = [
  { id: 'c1', number: 1, name: '侯友宜' },
  { id: 'c2', number: 2, name: '賴清德' },
];
const v = (voice: number, start: number, end: number, text: string) => ({ piece: 0, voice, start, end, text });

async function runWith(voices: VoiceSegment[] | undefined, saved: Partial<SpeakersFile>) {
  const { json } = await fetch(`${app.url}/api/runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ source: { kind: 'paste' } }),
  }).then(async (r) => ({ json: await r.json() }));
  const id = json.run.id as string;
  await runs.completeStage(id, 'transcript', { cues, title: 't', ...(voices ? { voices } : {}) });
  await runs.completeStage(
    id,
    'speakers',
    {
      manual: true,
      tier: 1,
      candidates: cands,
      moderator: '李進勇',
      segments: [],
      speakers: new Array(40).fill('mod'),
      trimmedSeconds: 0,
      usedMeta: false,
      meta: null,
      marks: [],
      ...saved,
    },
    { candidates: cands },
  );
  return id;
}

test('suggest asks the turn model: named turns become marks, the same speaker joins, unknown voices need a choice, user marks and user kinds stay', async () => {
  const voices = [
    v(0, 0, 99, '主持人：請賴清德先生回答，時間兩分鐘。'),
    v(1, 101, 149, '賴：我覺得這個問題很重要，第一是交通。'),
    v(2, 151, 199, '賴：我要補充一點，關於住宅的部分。'), // 同一位講者：併進前一輪
    v(3, 250, 299, '侯：我要問賴先生一個問題。'),
    v(0, 300, 339, '主持人：好，下一位。'),
    v(4, 350, 399, '我是媒體，想問交通。'), // 模型不知道是誰
  ];
  const id = await runWith(voices, {
    marks: [{ cue: 30, speaker: 'c1' }],
    sections: [{ from: 25, to: 29, kind: 'statement' }],
  });
  const r = await call('POST', `/api/runs/${id}/speakers/suggest`);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(requests.includes('fake/turns'));
  const s = (await call('GET', `/api/runs/${id}`)).json.speakers;
  // 10：c2（101 秒）；15 的 c2 併掉；25：c1；30：使用者標的 c1 留著（模型的主持人落在同一個 cue，不用）；35：不知道是誰
  assert.deepEqual(s.marks, [
    { cue: 10, speaker: 'c2', suggested: true },
    { cue: 25, speaker: 'c1', suggested: true },
    { cue: 30, speaker: 'c1' },
    { cue: 35, speaker: 'other', suggested: true, unknown: true },
  ]);
  // 輪次：主持人 0–9、c2 10–24、c1 25–34（兩個 c1 標記是同一輪）、其他 35–39。
  // 種類：c1 那一輪開頭在使用者選的申論裡，留著；其他輪次用建議的交叉詰問
  assert.deepEqual(s.sections, [
    { from: 0, to: 24, kind: 'cross' },
    { from: 25, to: 34, kind: 'statement' },
    { from: 35, to: 39, kind: 'cross' },
  ]);
});

test('a run without voice segments gets no suggestions and no kinds, and nothing is sent', async () => {
  const before = requests.length;
  const id = await runWith(undefined, { marks: [{ cue: 5, speaker: 'c1' }] });
  assert.equal((await call('POST', `/api/runs/${id}/speakers/suggest`)).status, 200);
  const s = (await call('GET', `/api/runs/${id}`)).json.speakers;
  assert.deepEqual(s.marks, [{ cue: 5, speaker: 'c1' }]);
  assert.equal(s.sections, undefined);
  assert.equal(requests.length, before);
});

test('cancel stops the suggestions on the server and saves nothing; a closed page alone does not stop them', async () => {
  const voices = [v(0, 0, 99, '主持人：慢慢說，請賴清德先生回答。'), v(1, 101, 149, '賴：我覺得這個問題很重要。')];
  // 按「取消」：伺服器停掉，什麼都不存
  const id = await runWith(voices, { marks: [{ cue: 30, speaker: 'c1' }] });
  const req = call('POST', `/api/runs/${id}/speakers/suggest`);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await call('POST', `/api/runs/${id}/speakers/cancel`)).json.cancelled, true);
  assert.equal((await req).status, 409);
  // 網頁關掉（請求斷了）但沒有按取消：伺服器做完，照樣存
  const id2 = await runWith(voices, { marks: [{ cue: 30, speaker: 'c1' }] });
  const ac = new AbortController();
  const gone = fetch(`${app.url}/api/runs/${id2}/speakers/suggest`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: ac.signal,
  }).catch((e) => e);
  await new Promise((r) => setTimeout(r, 300));
  ac.abort();
  await gone;
  await new Promise((r) => setTimeout(r, 2000)); // 等模型回答之後：伺服器也不能存
  assert.deepEqual((await call('GET', `/api/runs/${id}`)).json.speakers.marks, [{ cue: 30, speaker: 'c1' }]);
  assert.ok(
    (await call('GET', `/api/runs/${id2}`)).json.speakers.marks.some((m: { suggested?: boolean }) => m.suggested),
    'the closed page still got its suggestions',
  );
});
