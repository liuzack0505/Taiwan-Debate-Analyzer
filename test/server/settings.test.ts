// 設定：預設值、範圍、金鑰不外流、寫進 .env（保留其他行和註解，寫成功才生效）
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'vitest';
import {
  publicSettings,
  saveSettings,
  SETTINGS,
  settingKey,
  settingNum,
  settingText,
  updateEnvText,
  validateChanges,
} from '#lib/server/settings.ts';

const names = SETTINGS.map((d) => d.env);
let saved: Record<string, string | undefined>;
let dir: string;
beforeEach(() => {
  saved = Object.fromEntries([...names, 'SETTINGS_ENV_FILE'].map((k) => [k, process.env[k]]));
  for (const k of names) delete process.env[k];
  dir = mkdtempSync(path.join(tmpdir(), 'debate-settings-'));
  process.env.SETTINGS_ENV_FILE = path.join(dir, '.env');
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved))
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
});

test('defaults, invalid values and values out of range', () => {
  assert.equal(settingText('OPENROUTER_MODEL'), 'anthropic/claude-haiku-5.5');
  assert.equal(settingText('JEV_MODEL'), 'jev-1.14.0');
  assert.equal(settingNum('ANALYSIS_BATCH'), 20);
  assert.equal(settingNum('LOW_CONFIDENCE'), 50);
  assert.equal(settingNum('CHUNK_SECONDS'), 120);
  assert.equal(settingKey('TYPESAFE_API_KEY'), null);
  process.env.ANALYSIS_BATCH = 'abc';
  assert.equal(settingNum('ANALYSIS_BATCH'), 20);
  process.env.JEV_CONCURRENCY = '999';
  assert.equal(settingNum('JEV_CONCURRENCY'), 32);
  process.env.CONTEXT_BEFORE = '0';
  assert.equal(settingNum('CONTEXT_BEFORE'), 0);
});

test('keys are given to the page only as set and the last 4 characters', () => {
  process.env.OPENROUTER_API_KEY = 'sk-or-v1-secret-3f9a';
  const p = publicSettings();
  assert.deepEqual(p.values.OPENROUTER_API_KEY, { set: true, last4: '3f9a', default: null });
  assert.deepEqual(p.values.TYPESAFE_API_KEY, { set: false, last4: null, default: null });
  assert.ok(!JSON.stringify(p).includes('secret'));
  assert.equal(p.values.ANALYSIS_BATCH.value, 20);
});

test('every change is checked first; one bad value refuses the whole save', () => {
  assert.deepEqual(validateChanges({ ANALYSIS_BATCH: 30, SPLIT_MODEL: ' a/b ' }), {
    ANALYSIS_BATCH: '30',
    SPLIT_MODEL: 'a/b',
  });
  assert.throws(() => validateChanges({ ANALYSIS_BATCH: 0 }), /5–100/);
  assert.throws(() => validateChanges({ ANALYSIS_BATCH: 2.5 }), /整數/);
  assert.throws(() => validateChanges({ NOPE: 1 }), /沒有這個設定/);
  assert.throws(() => validateChanges({ SPLIT_MODEL: '' }), /空的/);
  assert.throws(() => validateChanges({ OPENROUTER_API_KEY: 'a\nTYPESAFE_API_KEY=x' }), /空白/);
  assert.throws(() => validateChanges({ OPENROUTER_MODEL: 'a#b' }), /#/);
});

test('.env: a line is replaced, a missing one goes after its commented line or at the end, the rest stays', () => {
  const text = [
    '# 金鑰',
    'TYPESAFE_API_KEY=old',
    '',
    '# OPENROUTER_MODEL=nvidia/x',
    '# 其他',
    'DATA_DIR=./data',
    '',
  ].join('\n');
  const out = updateEnvText(text, { TYPESAFE_API_KEY: 'new', OPENROUTER_MODEL: 'a/b', ANALYSIS_BATCH: '30' });
  assert.equal(
    out,
    [
      '# 金鑰',
      'TYPESAFE_API_KEY=new',
      '',
      '# OPENROUTER_MODEL=nvidia/x',
      'OPENROUTER_MODEL=a/b',
      '# 其他',
      'DATA_DIR=./data',
      'ANALYSIS_BATCH=30',
      '',
    ].join('\n'),
  );
});

test('saving writes .env and applies at once; a failed write changes nothing', async () => {
  writeFileSync(process.env.SETTINGS_ENV_FILE!, '# 我的設定\nDATA_DIR=./data\n');
  const p = await saveSettings({ ANALYSIS_BATCH: 30, TYPESAFE_API_KEY: 'ts-key-1234' });
  assert.equal(
    readFileSync(process.env.SETTINGS_ENV_FILE!, 'utf8'),
    '# 我的設定\nDATA_DIR=./data\nANALYSIS_BATCH=30\nTYPESAFE_API_KEY=ts-key-1234\n',
  );
  assert.equal(settingNum('ANALYSIS_BATCH'), 30);
  assert.deepEqual(p.values.TYPESAFE_API_KEY, { set: true, last4: '1234', default: null });
  await assert.rejects(saveSettings({ ANALYSIS_BATCH: 0 }), /5–100/);
  chmodSync(dir, 0o500); // 資料夾不能寫：暫存檔建不起來
  try {
    await assert.rejects(saveSettings({ ANALYSIS_BATCH: 40 }), /寫不進/);
  } finally {
    chmodSync(dir, 0o700);
  }
  assert.equal(settingNum('ANALYSIS_BATCH'), 30, 'nothing applied');
});
