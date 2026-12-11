import '../env.ts'; // 這個模組載入時就讀設定，要先讀 .env
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { chmod, mkdir, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import type { Progress } from '#lib/definition/type/run.ts';

export type OnProgress = (p: Progress) => void;

// 只用來下載音訊（字幕走 youtubei.js）。二進位檔第一次需要時自動下載，使用者不用安裝
const BIN_DIR = process.env.YT_DLP_DIR || path.join(homedir(), '.cache', 'debate-analyzer', 'bin');
const RELEASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';

function assetName(): string {
  if (process.platform === 'darwin') return 'yt-dlp_macos';
  if (process.platform === 'win32') return 'yt-dlp.exe';
  if (process.platform === 'linux') return process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  throw new Error(`此平台（${process.platform}）沒有 yt-dlp 可下載`);
}

export function binPath(): string {
  return process.env.YT_DLP_PATH || path.join(BIN_DIR, assetName());
}

export async function ensureYtDlp(
  onProgress: OnProgress = () => {},
  { force = false }: { force?: boolean } = {},
): Promise<string> {
  const file = binPath();
  if (process.env.YT_DLP_PATH) {
    if (!existsSync(file)) throw new Error(`YT_DLP_PATH 指向的檔案不存在：${file}`);
    return file;
  }
  if (existsSync(file) && !force) return file;

  await mkdir(BIN_DIR, { recursive: true });
  const res = await fetch(RELEASE + assetName(), { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`yt-dlp 下載失敗（HTTP ${res.status}）`);
  const total = Number(res.headers.get('content-length')) || 0;
  const tmp = `${file}.part`;
  let got = 0;
  let last = 0;
  const body = Readable.fromWeb(res.body as unknown as WebReadableStream);
  body.on('data', (c: Buffer) => {
    got += c.length;
    if (Date.now() - last > 500) {
      last = Date.now();
      onProgress({ stage: 'ytdlp', done: got, total });
    }
  });
  try {
    await pipeline(body, createWriteStream(tmp));
    await chmod(tmp, 0o755);
    await rename(tmp, file);
  } catch (e) {
    rm(tmp, { force: true }).catch(() => {});
    throw new Error(`yt-dlp 下載失敗：${(e as Error).message}`);
  }
  onProgress({ stage: 'ytdlp', done: total, total });
  return file;
}

function run(
  bin: string,
  args: string[],
  { onLine, signal }: { onLine?: (line: string) => void; signal?: AbortSignal } = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { signal });
    let err = '';
    let buf = '';
    p.stdout.on('data', (d: Buffer) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      lines.forEach((l) => onLine?.(l));
    });
    p.stderr.on('data', (d: Buffer) => (err += d));
    p.on('error', reject);
    p.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(err.trim().split('\n').pop() || `yt-dlp exit ${code}`)),
    );
  });
}

// 下載最佳音訊到 dir，回傳檔案路徑。失敗時自我更新一次再重試（YouTube 常改版）
export async function downloadAudio(
  videoId: string,
  dir: string,
  { onProgress = () => {}, signal }: { onProgress?: OnProgress; signal?: AbortSignal } = {},
): Promise<string> {
  const out = path.join(dir, 'source.%(ext)s');
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--progress',
    '--newline',
    '-f',
    'bestaudio/best',
    '--progress-template',
    'download:PROG %(progress.downloaded_bytes)s/%(progress.total_bytes)s/%(progress.total_bytes_estimate)s',
    '--print',
    'after_move:filepath',
    '-o',
    out,
    `https://www.youtube.com/watch?v=${videoId}`,
  ];
  let lastTick = 0;
  let bin = await ensureYtDlp(onProgress);
  onProgress({ stage: 'audio', done: 0, total: 0 }); // yt-dlp 起動要幾秒才會吐出進度，先讓畫面顯示這一步
  for (let attempt = 0; ; attempt++) {
    let file: string | undefined;
    try {
      await run(bin, args, {
        signal,
        onLine: (l) => {
          const m = l.match(/^PROG (\d+)\/(\w+)\/(\w+)/);
          if (m) {
            if (Date.now() - lastTick < 500) return;
            lastTick = Date.now();
            onProgress({ stage: 'audio', done: Number(m[1]), total: Number(m[2]) || Number(m[3]) || 0 });
          } else if (l.trim()) file = l.trim();
        },
      });
      if (!file) throw new Error('yt-dlp 沒有輸出音訊檔');
      return file;
    } catch (e) {
      if (signal?.aborted || attempt > 0 || process.env.YT_DLP_PATH) throw e;
      bin = await ensureYtDlp(onProgress, { force: true });
    }
  }
}
