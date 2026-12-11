// 設定頁的設定：每一項的環境變數名稱、分組、說明、預設值和範圍都在這裡。
// 目前的值從 process.env 讀（啟動時 .env 讀進來；設定頁儲存時寫進 .env 並改 process.env），所以存了馬上生效、不用重開。
// 每一步在開始時讀一次（settingText / settingNum），跑到一半不會換。金鑰只回報有沒有設定和最後 4 個字，不會送回頁面。
import './env.ts';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type SettingGroup = 'keys' | 'models' | 'pipeline' | 'advanced';
export type SettingKind = 'key' | 'model' | 'int' | 'percent';

export interface SettingDef {
  env: string;
  group: SettingGroup;
  label: string;
  desc: string;
  kind: SettingKind;
  default: string | number | null;
  unit?: string;
  min?: number;
  max?: number;
  /** 金鑰：到哪裡申請 */
  link?: { label: string; href: string };
}

export const DEFAULT_TEXT_MODEL = 'anthropic/claude-haiku-5.5';

export const SETTINGS: SettingDef[] = [
  {
    env: 'OPENROUTER_API_KEY',
    group: 'keys',
    kind: 'key',
    default: null,
    label: 'OpenRouter',
    desc: '找候選人、語音轉文字、建議講者、切分單位、找交鋒和政見摘要',
    link: { label: '到 OpenRouter 取得金鑰', href: 'https://openrouter.ai/keys' },
  },
  {
    env: 'TYPESAFE_API_KEY',
    group: 'keys',
    kind: 'key',
    default: null,
    label: 'TypeSafe（Jev）',
    desc: '逐句分類',
    link: { label: '到 TypeSafe 取得金鑰', href: 'https://typesafe.ai' },
  },
  {
    env: 'OPENROUTER_MODEL',
    group: 'models',
    kind: 'model',
    default: DEFAULT_TEXT_MODEL,
    label: '文字模型',
    desc: '找候選人、建議每一輪的講者和段落種類、整理政見摘要。',
  },
  {
    env: 'SPLIT_MODEL',
    group: 'models',
    kind: 'model',
    default: DEFAULT_TEXT_MODEL,
    label: '切分單位',
    desc: '把每一輪發言切成一個問題、一個主張或一個回答。',
  },
  {
    env: 'EXCHANGE_MODEL',
    group: 'models',
    kind: 'model',
    default: DEFAULT_TEXT_MODEL,
    label: '找交鋒',
    desc: '讀整場逐字稿，找出每個單位在回應前面的哪些話、是不是要對方回答，再把談同一件事的單位分成討論點。一場辯論約 US$0.13。',
  },
  {
    env: 'RECHECK_MODEL',
    group: 'models',
    kind: 'model',
    default: DEFAULT_TEXT_MODEL,
    label: '複查低信心',
    desc: 'Jev 信心低於門檻的答案，交給這個模型讀整場逐字稿重選。',
  },
  {
    env: 'TRANSCRIBE_MODEL',
    group: 'models',
    kind: 'model',
    default: 'microsoft/mai-transcribe-2',
    label: '語音轉文字',
    desc: '把影片音訊轉成有標點的逐字稿，也分出不同的說話者。約 US$0.10／音訊小時。',
  },
  {
    env: 'JEV_MODEL',
    group: 'models',
    kind: 'model',
    default: 'jev-1.14.0',
    label: 'Jev 分類模型',
    desc: '固定版本，不同場次的結果才能互相比較。',
  },
  {
    env: 'JEV_CONCURRENCY',
    group: 'pipeline',
    kind: 'int',
    default: 8,
    min: 1,
    max: 32,
    unit: '個',
    label: '同時送出的分類請求',
    desc: 'Jev 帳號上限約每秒 80 個請求。調高會比較快，也比較容易被限流。',
  },
  {
    env: 'ANALYSIS_BATCH',
    group: 'pipeline',
    kind: 'int',
    default: 20,
    min: 5,
    max: 100,
    unit: '句',
    label: '每批句數',
    desc: '分類每做完這麼多句就存檔一次。取消或中斷後，已存的都保留。',
  },
  {
    env: 'CONTEXT_BEFORE',
    group: 'pipeline',
    kind: 'int',
    default: 4,
    min: 0,
    max: 10,
    unit: '句',
    label: '每句附上的前文',
    desc: '分類一句話時，一起給 Jev 看前面幾句，幫助它理解指的是什麼。',
  },
  {
    env: 'CONTEXT_AFTER',
    group: 'pipeline',
    kind: 'int',
    default: 2,
    min: 0,
    max: 10,
    unit: '句',
    label: '每句附上的後文',
    desc: '一句話可能只是一段話的前半，所以也給後面幾句。',
  },
  {
    env: 'MIN_UNIT_CHARS',
    group: 'pipeline',
    kind: 'int',
    default: 10,
    min: 0,
    max: 30,
    unit: '字',
    label: '短句併入鄰句的字數',
    desc: '少於這麼多字（不算標點）的句子，會併進同一位講者的鄰近句子。',
  },
  {
    env: 'UNIT_SPLIT_CONCURRENCY',
    group: 'pipeline',
    kind: 'int',
    default: 4,
    min: 1,
    max: 12,
    unit: '輪',
    label: '同時切分的輪數',
    desc: '切分單位和建議講者時，同時送給模型的請求數。模型被限流時調小。',
  },
  {
    env: 'EXCHANGE_CONCURRENCY',
    group: 'pipeline',
    kind: 'int',
    default: 4,
    min: 1,
    max: 12,
    unit: '輪',
    label: '同時找交鋒的輪數',
    desc: '找交鋒時，同時送給模型的請求數（第一輪先單獨送，讓逐字稿進快取）。模型被限流時調小。',
  },
  {
    env: 'SUMMARY_CONCURRENCY',
    group: 'pipeline',
    kind: 'int',
    default: 4,
    min: 1,
    max: 12,
    unit: '位',
    label: '同時整理的候選人',
    desc: '政見摘要同時整理幾位候選人。模型被限流時調小。',
  },
  {
    env: 'LOW_CONFIDENCE',
    group: 'pipeline',
    kind: 'percent',
    default: 50,
    min: 0,
    max: 100,
    unit: '%',
    label: '信心門檻',
    desc: '信心低於這個值的句子，會標示「建議複查」；Jev 信心低於這個值的答案，也會交給複查模型重選。',
  },
  {
    env: 'CHUNK_SECONDS',
    group: 'advanced',
    kind: 'int',
    default: 120,
    min: 30,
    max: 240,
    unit: '秒',
    label: '音訊切段長度',
    desc: '語音轉文字時每一段音訊的目標長度。服務每個請求有 60 秒的處理上限，太長容易逾時。',
  },
  {
    env: 'ASR_KEYWORD_MAX',
    group: 'advanced',
    kind: 'int',
    default: 30,
    min: 0,
    max: 200,
    unit: '個',
    label: '關鍵字上限',
    desc: '送給語音轉文字的名字清單最多幾個；太多不相干的詞反而會聽錯。',
  },
];

const byEnv = new Map(SETTINGS.map((d) => [d.env, d]));

const def = (env: string): SettingDef => {
  const d = byEnv.get(env);
  if (!d) throw new Error(`沒有這個設定：${env}`);
  return d;
};
/** 金鑰：沒設是 null */
export const settingKey = (env: string): string | null => (def(env), process.env[env]?.trim() || null);
/** 模型：沒設就是預設值 */
export const settingText = (env: string): string => process.env[env]?.trim() || (def(env).default as string);
/** 數字：沒設或不合法就是預設值，超出範圍就夾到範圍內 */
export function settingNum(env: string): number {
  const d = def(env);
  const raw = process.env[env]?.trim();
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return d.default as number;
  return Math.min(d.max!, Math.max(d.min!, Math.round(n)));
}

/** 給頁面看的設定：金鑰只有 set 和 last4，其他是目前的值和預設值 */
export interface PublicValue {
  value?: string | number;
  set?: boolean;
  last4?: string | null;
  default: string | number | null;
}
export function publicSettings(): { settings: SettingDef[]; values: Record<string, PublicValue> } {
  const values: Record<string, PublicValue> = {};
  for (const d of SETTINGS) {
    if (d.kind === 'key') {
      const k = settingKey(d.env);
      values[d.env] = { set: Boolean(k), last4: k ? k.slice(-4) : null, default: null };
    } else values[d.env] = { value: d.kind === 'model' ? settingText(d.env) : settingNum(d.env), default: d.default };
  }
  return { settings: SETTINGS, values };
}

export class SettingsError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** 檢查要存的值：全部合法才回傳正規化後的值，有一個不合法就整個拒絕 */
export function validateChanges(changes: unknown): Record<string, string> {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes))
    throw new SettingsError('格式不對：要是 { 名稱: 值 }');
  const out: Record<string, string> = {};
  for (const [env, v] of Object.entries(changes as Record<string, unknown>)) {
    const d = byEnv.get(env);
    if (!d) throw new SettingsError(`沒有這個設定：${env}`);
    if (d.kind === 'key' || d.kind === 'model') {
      const s = typeof v === 'string' ? v.trim() : '';
      if (!s) throw new SettingsError(`「${d.label}」不能是空的`);
      if (/[\s#"'\\]/.test(s)) throw new SettingsError(`「${d.label}」不能有空白、#、引號或反斜線`);
      if (s.length > 300) throw new SettingsError(`「${d.label}」太長`);
      out[env] = s;
    } else {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (!Number.isInteger(n) || n < d.min! || n > d.max!)
        throw new SettingsError(`「${d.label}」要是 ${d.min}–${d.max} 的整數`);
      out[env] = String(n);
    }
  }
  return out;
}

/** .env 的位置：測試用 SETTINGS_ENV_FILE，平常是執行網站的資料夾裡的 .env（和啟動時讀的同一個） */
export const envFile = (): string => process.env.SETTINGS_ENV_FILE || path.join(process.cwd(), '.env');

/** 把設定寫進 .env 的文字：有 NAME= 的那一行就換掉；沒有的話加在註解掉的「# NAME=」那一行後面，再沒有就加在最後。其他行一律不動 */
export function updateEnvText(text: string, changes: Record<string, string>): string {
  const lines = text.split('\n');
  for (const [env, value] of Object.entries(changes)) {
    const line = `${env}=${value}`;
    const at = lines.findIndex((l) => new RegExp(`^\\s*(export\\s+)?${env}\\s*=`).test(l));
    if (at >= 0) {
      lines[at] = line;
      continue;
    }
    const commented = lines.findIndex((l) => new RegExp(`^\\s*#\\s*${env}\\s*=`).test(l));
    if (commented >= 0) lines.splice(commented + 1, 0, line);
    else {
      if (lines.length && lines.at(-1) === '') lines.splice(lines.length - 1, 0, line);
      else lines.push(line);
    }
  }
  return lines.join('\n');
}

// 一次只存一份：兩個分頁同時按儲存，後到的等前一個寫完
let queue: Promise<unknown> = Promise.resolve();

/** 檢查、寫進 .env（先寫暫存檔再換名），寫成功才改 process.env；寫不了就什麼都不改 */
export async function saveSettings(changes: unknown): Promise<ReturnType<typeof publicSettings>> {
  const valid = validateChanges(changes); // 不合法：這個 promise 被拒絕，什麼都不寫
  const run = queue.then(async () => {
    if (!Object.keys(valid).length) return publicSettings();
    const file = envFile();
    const before = existsSync(file) ? await readFile(file, 'utf8') : '';
    const tmp = `${file}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, updateEnvText(before, valid), { mode: 0o600 });
      await rename(tmp, file);
    } catch (e) {
      await rm(tmp, { force: true }).catch(() => {});
      throw new SettingsError(`寫不進 ${path.basename(file)}：${(e as Error).message}`, 500);
    }
    for (const [env, v] of Object.entries(valid)) process.env[env] = v;
    return publicSettings();
  });
  queue = run.catch(() => {});
  return run;
}
