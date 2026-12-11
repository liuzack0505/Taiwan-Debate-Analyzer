import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, test } from 'vitest';
import type { Progress } from '#lib/definition/type/run.ts';
import {
  buildKeywordHints,
  charsFromResponse,
  CloudAsrError,
  MAX_HINTS,
  planChunks,
  transcribeAudio,
  transcribeChunk,
  wavSeconds,
} from '#lib/server/transcript/cloud-asr.ts';

// 16 kHz 單聲道 16-bit 的靜音 wav（只需要長度對）
function silentWav(seconds: number) {
  const rate = 16000;
  const pcm = Buffer.alloc(Math.round(seconds * rate) * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// 假的 OpenRouter 語音端點：每個請求依序拿一個回應（{ status, body }），用完回預設內容
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const requests: { auth: string | undefined; body: any }[] = [];
let script: { status: number; body: unknown }[] = [];
const fake = createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => (raw += d));
  req.on('end', () => {
    requests.push({ auth: req.headers.authorization, body: JSON.parse(raw || '{}') });
    const next = script.shift() ?? {
      status: 200,
      body: {
        text: '你好，世界。',
        words: [...'你好世界'].map((word, i) => ({ word, start: i * 0.5, end: i * 0.5 + 0.4 })),
        usage: { seconds: 2, cost: 0.001 },
      },
    };
    res.writeHead(next.status, { 'content-type': 'application/json' }).end(JSON.stringify(next.body));
  });
});
await new Promise<void>((r) => fake.listen(0, r));
process.env.OPENROUTER_AUDIO_ENDPOINT = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/audio`;
process.env.OPENROUTER_API_KEY = 'test-key';
afterAll(() => fake.close());
const wav2s = silentWav(2);
const noWait = { sleepImpl: async () => {} };
const reset = (s: { status: number; body: unknown }[] = []) => {
  requests.length = 0;
  script = s;
};

test('charsFromResponse puts each character on its word time, handles multi-character words and offsets', () => {
  const words = [
    { word: '我', start: 0, end: 0.2 },
    { word: '的', start: 0.3, end: 0.5 },
    { word: '2024', start: 1, end: 1.4 },
    { word: 'NCC', start: 2, end: 2.3 },
  ];
  const { chars, mismatch } = charsFromResponse('我的，2024NCC。', words, 120);
  assert.equal(mismatch, 0);
  assert.equal(chars.map((c) => c.ch).join(''), '我的2024NCC');
  assert.deepEqual([chars[0].start, chars[0].end], [120, 120.2]);
  assert.equal(chars[1].mark, '，');
  assert.equal(chars.at(-1)!.mark, '。');
  assert.ok(Math.abs(chars[3].start - 121.1) < 1e-9, 'second character of 2024 starts a quarter into the word');
});

test('charsFromResponse keeps going when the word list does not match the text and reports it', () => {
  const { chars, mismatch } = charsFromResponse('一二三四。', [{ word: '一二三', start: 0, end: 3 }], 0);
  assert.equal(chars.length, 4);
  assert.ok(mismatch > 0);
  assert.ok(chars.every((c) => Number.isFinite(c.start)));
  assert.deepEqual(charsFromResponse('', [], 0).chars, []);
});

test('transcribeChunk sends the model, wav, language and word timestamps, and returns text, words and cost', async () => {
  reset();
  const r = await transcribeChunk(wav2s, noWait);
  assert.equal(requests.length, 1);
  const { auth, body } = requests[0];
  assert.equal(auth, 'Bearer test-key');
  assert.equal(body.model, 'microsoft/mai-transcribe-2');
  assert.equal(body.language, 'zh');
  assert.equal(body.response_format, 'verbose_json');
  assert.deepEqual(body.timestamp_granularities, ['word']);
  assert.equal(body.input_audio.format, 'wav');
  assert.equal(Buffer.from(body.input_audio.data, 'base64').toString('ascii', 0, 4), 'RIFF');
  assert.deepEqual(
    body.provider,
    { options: { azure: { diarization: { enabled: true } } } },
    'diarization always, no keyword list when there are no phrases',
  );
  assert.deepEqual([r.text, r.words.length, r.cost], ['你好，世界。', 4, 0.001]);
});

test('TRANSCRIBE_MODEL changes the model', async () => {
  reset();
  process.env.TRANSCRIBE_MODEL = 'elevenlabs/scribe-v2';
  try {
    await transcribeChunk(wav2s, noWait);
  } finally {
    delete process.env.TRANSCRIBE_MODEL;
  }
  assert.equal(requests[0].body.model, 'elevenlabs/scribe-v2');
});

test('buildKeywordHints keeps only distinct names, at most 30', () => {
  assert.deepEqual(buildKeywordHints(), []);
  assert.deepEqual(
    buildKeywordHints({
      candidates: [{ name: '侯友宜' }, { name: ' 賴 清德 ' }, { name: '侯友宜' }, { name: '' }, {}],
      moderator: '李進勇',
    }),
    ['侯友宜', '賴清德', '李進勇'],
  );
  const many = Array.from({ length: 40 }, (_, i) => ({ name: `候選人${i}號` }));
  assert.equal(buildKeywordHints({ candidates: many }).length, MAX_HINTS);
  assert.equal(MAX_HINTS, 30);
});

test('transcribeChunk sends the names as the azure phrase list', async () => {
  reset();
  await transcribeChunk(wav2s, { ...noWait, phrases: ['侯友宜', '賴清德'] });
  assert.deepEqual(requests[0].body.provider, {
    options: { azure: { phraseList: { phrases: ['侯友宜', '賴清德'] }, diarization: { enabled: true } } },
  });
});

test('transcribeChunk retries a rate limit and a server error, then succeeds', async () => {
  reset([
    { status: 429, body: { error: { message: 'slow down' } } },
    { status: 502, body: { error: { message: 'bad gateway' } } },
  ]);
  const waits: number[] = [];
  const r = await transcribeChunk(wav2s, { sleepImpl: async (ms) => waits.push(ms) });
  assert.equal(requests.length, 3);
  assert.deepEqual(waits, [2000, 4000]);
  assert.equal(r.text, '你好，世界。');
});

test('a refused request drops diarization first, then the keyword list, and the chunk is sent again', async () => {
  reset([{ status: 400, body: { error: { message: 'Provider returned 400' } } }]);
  let r = await transcribeChunk(wav2s, { ...noWait, phrases: ['侯友宜'] });
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].body.provider, { options: { azure: { phraseList: { phrases: ['侯友宜'] } } } }); // 先拿掉說話者辨識
  assert.equal(r.text, '你好，世界。');
  reset([
    { status: 400, body: { error: { message: 'no' } } },
    { status: 400, body: { error: { message: 'no' } } },
  ]);
  r = await transcribeChunk(wav2s, { ...noWait, phrases: ['侯友宜'] });
  assert.equal(requests.length, 3);
  assert.equal(requests[2].body.provider, undefined); // 再拿掉清單
  assert.deepEqual(r.segments, []);
  // 沒有清單：拿掉說話者辨識還是 400 就不再重送
  reset([
    { status: 400, body: { error: { message: 'bad audio' } } },
    { status: 400, body: { error: { message: 'bad audio' } } },
  ]);
  await assert.rejects(transcribeChunk(wav2s, noWait), /回傳 400.*bad audio/);
  assert.equal(requests.length, 2);
});

test('transcribeChunk returns the voice segments with a speaker number; segments without one are left out', async () => {
  reset([
    {
      status: 200,
      body: {
        text: '請甲回答。我是甲。',
        words: [...'請甲回答我是甲'].map((word, i) => ({
          word,
          start: i * 0.3,
          end: i * 0.3 + 0.2,
          speaker: i < 4 ? 1 : 0,
        })),
        segments: [
          { id: 0, start: 0, end: 1.1, text: '請甲回答。', speaker: 1 },
          { id: 1, start: 1.2, end: 2, text: '我是甲。', speaker: 0 },
          { id: 2, start: 2, end: 2.1, text: '', speaker: 0 },
          { id: 3, start: 2.1, end: 2.5, text: '沒有說話者。' },
        ],
        usage: { cost: 0.001 },
      },
    },
  ]);
  const r = await transcribeChunk(wav2s, noWait);
  assert.deepEqual(r.segments, [
    { start: 0, end: 1.1, speaker: 1, text: '請甲回答。' },
    { start: 1.2, end: 2, speaker: 0, text: '我是甲。' },
  ]);
  reset();
  assert.deepEqual((await transcribeChunk(wav2s, noWait)).segments, []); // 服務沒有回 segments
});

test('a chunk that keeps failing fails the transcription and the message names the time range', async () => {
  reset(Array.from({ length: 10 }, () => ({ status: 500, body: { error: { message: 'boom' } } })));
  const wav = silentWav(300);
  await assert.rejects(
    transcribeAudio(wav, planChunks([], 300), {
      concurrency: 1,
      request: (w, o) => transcribeChunk(w, { ...o, ...noWait }),
    }),
    (e) => e instanceof CloudAsrError && e.status === 502 && /第 0–120 秒轉錄失敗.*500.*boom/.test(e.message),
  );
  assert.equal(requests.length, 5, 'one try plus four retries');
});

test('transcribeAudio covers every chunk in order with video-time offsets and reports progress', async () => {
  const wav = silentWav(250);
  const chunks = planChunks([], 250); // 0–120、120–250
  const seen: string[][] = [];
  // 第二段比第一段先回來也要排在後面
  const request = async (w: Buffer, { phrases }: { phrases: string[] }) => {
    const sec = Math.round(wavSeconds(w));
    seen.push(phrases);
    if (sec < 125) await new Promise((r) => setTimeout(r, 20));
    return {
      text: sec > 125 ? '後面。' : '前面，',
      words: [...(sec > 125 ? '後面' : '前面')].map((word, i) => ({ word, start: i, end: i + 0.9 })),
      segments: [{ start: 0.5, end: 1.9, speaker: 0, text: sec > 125 ? '後面。' : '前面，' }],
      cost: 0.01,
    };
  };
  const progress: Progress[] = [];
  const warns: string[] = [];
  const { chars, cost, voices } = await transcribeAudio(wav, chunks, {
    phrases: ['侯友宜'],
    concurrency: 2,
    request,
    onProgress: (p) => progress.push(p),
    onWarn: (m) => warns.push(m),
  });
  assert.equal(chars.map((c) => c.ch).join(''), '前面後面');
  assert.deepEqual(
    chars.map((c) => c.start),
    [0, 1, 120, 121],
  );
  assert.equal(chars[1].mark, '，');
  assert.equal(chars.at(-1)!.mark, '。');
  assert.equal(Math.round(cost * 100) / 100, 0.02);
  assert.deepEqual(seen, [['侯友宜'], ['侯友宜']]);
  assert.deepEqual(
    progress.map((p) => [p.stage, p.total]),
    [
      ['chunks', 2],
      ['chunks', 2],
    ],
  );
  assert.deepEqual(progress.map((p) => p.done!).sort(), [1, 2]);
  assert.deepEqual(warns, []);
  // 說話者：時間換成影片裡的秒數，記下是第幾段音訊（編號每一段重新算）
  assert.deepEqual(voices, [
    { piece: 0, voice: 0, start: 0.5, end: 1.9, text: '前面，' },
    { piece: 1, voice: 0, start: 120.5, end: 121.9, text: '後面。' },
  ]);
});

test('transcribeAudio reports a word list that does not match the text', async () => {
  const warns: string[] = [];
  const request = async () => ({ text: '一二三四。', words: [{ word: '一二三', start: 0, end: 3 }], cost: 0 });
  const { chars } = await transcribeAudio(silentWav(30), planChunks([], 30), { request, onWarn: (m) => warns.push(m) });
  assert.equal(chars.length, 4);
  assert.equal(warns.length, 1);
  assert.match(warns[0], /對不上/);
});

test('transcribeAudio stops when it is aborted', async () => {
  const ac = new AbortController();
  const request = async () => {
    ac.abort();
    return { text: '', words: [], cost: 0 };
  };
  await assert.rejects(
    transcribeAudio(silentWav(250), planChunks([], 250), { concurrency: 1, request, signal: ac.signal }),
    /已取消/,
  );
});

test('one chunk fails: the chunks being sent are aborted, no other chunk is sent, and the error names the chunk', async () => {
  const sent: number[] = [];
  const aborted: number[] = [];
  const request = async (w: Buffer, { signal }: { signal?: AbortSignal }) => {
    const sec = Math.round(wavSeconds(w));
    sent.push(sec);
    if (sent.length === 1) {
      await new Promise((r) => setTimeout(r, 5));
      throw Object.assign(new Error('伺服器錯誤'), { status: 500 });
    }
    return new Promise<never>((_, reject) =>
      signal?.addEventListener('abort', () => (aborted.push(sec), reject(new Error('aborted')))),
    );
  };
  const chunks = planChunks([], 370); // 三段
  assert.equal(chunks.length, 3);
  await assert.rejects(
    transcribeAudio(silentWav(370), chunks, { concurrency: 2, request }),
    (e: CloudAsrError) => /第 0–120 秒轉錄失敗：伺服器錯誤/.test(e.message) && e.status === 500,
  );
  assert.equal(sent.length, 2);
  assert.equal(aborted.length, 1);
});
