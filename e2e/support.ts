// 網頁測試共用：假的 OpenRouter（找候選人、語音辨識）、測試用的音訊、YouTube 播放器的替身、啟動網站。
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { startApp, type RunningApp } from '../test/helpers/app.ts';
import { basicAnswer } from '../test/helpers/model-answers.ts';
import { stepOf } from '../test/helpers/model.ts';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function wavFile(dir: string, seconds: number, name = 'audio.wav') {
  const pcm = Buffer.alloc(seconds * 32000);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  const file = path.join(dir, name);
  writeFileSync(file, Buffer.concat([h, pcm]));
  return file;
}

// 假的 OpenRouter：/chat 回候選人名單（chatDelay 毫秒後）、政見摘要、找回應的連線（每個單位都沒有連線）；/audio 回簡體帶標點的辨識結果（audioDelay 毫秒後）
export class Fakes {
  server!: Server;
  base = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  audio: any[] = [];
  chat: string[] = [];
  summaries: string[] = [];
  links: string[] = [];
  audioDelay = 0;
  chatDelay = 0;
  summaryDelay = 0;
  /** 轉錄回說話者辨識：前半是 0 號、後半是 1 號 */
  diarize = false;
  text = '各位观众大家好，今天谈预算。接下来请候选人发言。';
  candidates = [
    { name: '林志明', number: 1 },
    { name: '陳美玲', number: 2 },
    { name: '張建國', number: 3 },
  ];
  moderator = '王大明';

  async start() {
    this.server = createServer((req, res) => {
      let raw = '';
      req.on('data', (d) => (raw += d));
      req.on('end', async () => {
        const body = JSON.parse(raw || '{}');
        res.setHeader('content-type', 'application/json');
        if (req.url === '/audio') {
          this.audio.push(body);
          if (this.audioDelay) await sleep(this.audioDelay);
          const words = [...this.text.replace(/[，。]/g, '')].map((word, i) => ({
            word,
            start: i * 0.2,
            end: i * 0.2 + 0.18,
          }));
          const half = Math.floor(words.length / 2);
          const segments = this.diarize
            ? [
                {
                  speaker: 0,
                  start: 0,
                  end: words[half - 1].end,
                  text: words
                    .slice(0, half)
                    .map((w) => w.word)
                    .join(''),
                },
                {
                  speaker: 1,
                  start: words[half].start,
                  end: words.at(-1)!.end,
                  text: words
                    .slice(half)
                    .map((w) => w.word)
                    .join(''),
                },
              ]
            : undefined;
          return res.end(JSON.stringify({ text: this.text, words, segments, usage: { seconds: 8, cost: 0.002 } }));
        }
        // 政見摘要：引用請求裡的第一個句子編號
        if (String(body.messages?.[0]?.content ?? '').includes('政見方向')) {
          const user: string = body.messages[1].content;
          this.summaries.push(user);
          if (this.summaryDelay) await sleep(this.summaryDelay);
          const first = /^(s\d+)\|/m.exec(user)?.[1];
          return res.end(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      directions: [
                        { title: '交通', ideas: [{ text: '興建捷運綠線', sentenceIds: first ? [first] : [] }] },
                      ],
                    }),
                  },
                },
              ],
            }),
          );
        }
        // 找回應的連線：每個單位都沒有連線（請求的最後一段是「…小段 2 到 9；給的單位開頭是 2、5。」）。沒有討論線，所以不會有標題的請求
        if (String(body.messages?.[0]?.content ?? '').includes('每一段話是對著哪一段話說的')) {
          const parts = body.messages[1].content as { text: string }[];
          this.links.push(parts.at(-1)!.text);
          const m = /小段 (\d+) 到 (\d+)；給的單位開頭是 (.+)。$/.exec(parts.at(-1)!.text);
          const starts = m ? m[3].split('、').map(Number) : [];
          const units = starts.map((from, k) => ({
            from,
            to: (starts[k + 1] ?? Number(m![2]) + 1) - 1,
            replies: [],
            asks: false,
            setup: null,
          }));
          return res.end(
            JSON.stringify({ choices: [{ message: { content: JSON.stringify({ units }) } }], usage: { cost: 0.001 } }),
          );
        }
        // 切分單位、講者模型、複查、討論點：最小但能用的答案（和沒有模型時的結果一樣）
        const basic = basicAnswer(body.messages ?? []);
        if (basic)
          return res.end(JSON.stringify({ choices: [{ message: { content: basic } }], usage: { cost: 0.001 } }));
        // 不認得的請求：大聲失敗，不要拿候選人名單隨便回答
        if (stepOf(body.messages ?? []) !== 'candidates')
          return res.writeHead(500).end(
            JSON.stringify({
              error: {
                message: `假的 OpenRouter 不認得這個請求：${String(body.messages?.[0]?.content ?? '').slice(0, 40)}`,
              },
            }),
          );
        this.chat.push(body.messages?.at(-1)?.content ?? '');
        if (this.chatDelay) await sleep(this.chatDelay);
        res.end(
          JSON.stringify({
            choices: [
              { message: { content: JSON.stringify({ candidates: this.candidates, moderator: this.moderator }) } },
            ],
          }),
        );
      });
    });
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    this.base = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }
  reset() {
    this.audio = [];
    this.chat = [];
    this.summaries = [];
    this.links = [];
    this.audioDelay = 0;
    this.chatDelay = 0;
    this.summaryDelay = 0;
    this.diarize = false;
  }
  close() {
    this.server?.close();
  }
}

export const META = {
  title: '新港市長候選人政見發表會',
  description: '候選人：1號林志明、2號陳美玲、3號張建國；主持人：王大明\n0:02 林志明\n0:05 陳美玲',
};

// 啟動網站：假的 OpenRouter、測試音訊、固定的影片標題與說明；資料放在暫存資料夾
export async function startSite(
  fakes: Fakes,
  { seconds = 8, env = {} }: { seconds?: number; env?: Record<string, string> } = {},
): Promise<RunningApp & { dataDir: string }> {
  const tmp = mkdtempSync(path.join(tmpdir(), 'debate-e2e-'));
  const dataDir = path.join(tmp, 'data');
  const app = await startApp({
    DATA_DIR: dataDir,
    TYPESAFE_API_KEY: '', // 逐句分類用關鍵字（不送 Jev）；語言模型和語音辨識都送到假的 OpenRouter
    DEBATE_TEST_MOCK_REPLIES: '1', // 回應的連線、複查、討論點用模擬的（依輪次和類別）：探索頁的測試靠這份固定的資料
    CLOUD_ASR_RETRY_MS: '1',
    OPENROUTER_API_KEY: 'test',
    OPENROUTER_ENDPOINT: `${fakes.base}/chat`,
    OPENROUTER_MODEL: 'fake/model',
    OPENROUTER_AUDIO_ENDPOINT: `${fakes.base}/audio`,
    DEBATE_TEST_AUDIO: wavFile(tmp, seconds),
    DEBATE_TEST_META: JSON.stringify(META),
    ...env,
  });
  return Object.assign(app, { dataDir });
}

// YouTube 播放器的替身：不連 YouTube。window.__yt.time 是目前時間，seekTo 會改它並記在 window.__yt.seeks
export async function stubYouTube(page: Page) {
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        window.__yt = { time: 0, seeks: [], playing: false };
        class Player {
          constructor(el, opts) {
            const box = typeof el === 'string' ? document.getElementById(el) : el;
            const f = document.createElement('div');
            f.className = 'fake-player';
            f.textContent = '影片 ' + opts.videoId;
            box.replaceWith(f);
            setTimeout(() => opts.events?.onReady?.({ target: this }), 0);
          }
          getCurrentTime() { return window.__yt.time; }
          seekTo(t) { window.__yt.time = t; window.__yt.seeks.push(t); }
          playVideo() { window.__yt.playing = true; }
          pauseVideo() { window.__yt.playing = false; }
          destroy() {}
        }
        window.YT = { Player };
        setTimeout(() => window.onYouTubeIframeAPIReady?.(), 0);
      })();`,
    }),
  );
}

export const consoleErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on(
    'console',
    (m) => m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text()) && errors.push(m.text()),
  );
  return errors;
};

// 講者已經標好的分析（例如範例）：在「切分單位」這一步按開始（模擬模式是一句一個單位，馬上做完），頁面自己換到逐句分類
export async function splitUnits(page: Page) {
  await expect(page.locator('#step-units')).toBeVisible();
  await page.click('#start-units');
  await expect(page.locator('#step-analyze')).toBeVisible({ timeout: 30000 });
}

// 從任何一步：到「切分單位」按開始，等每一輪都切好，再到逐句分類
export async function unitsThenAnalysis(page: Page) {
  await page.click('[data-step="units"]');
  await page.click('#start-units');
  await expect(page.locator('#to-analysis')).toBeVisible({ timeout: 30000 });
  await page.click('#to-analysis');
  await expect(page.locator('#step-analyze')).toBeVisible();
}

// 第 4 步結果的分頁：統計（stats）、單位（units）、討論點（points）
export async function resultsTab(page: import('@playwright/test').Page, tab: 'stats' | 'units' | 'points') {
  await page.click(`#results-tabs [data-tab="${tab}"]`);
  await page.locator(`#results-tabs [data-tab="${tab}"][aria-selected="true"]`).waitFor();
}
