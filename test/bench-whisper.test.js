import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agreement, parseArgs, variantOptions } from '../scripts/bench-whisper.js';

test('agreement: identical = 1, whitespace ignored, one changed character in 100 is 0.99', () => {
  const t = '政見'.repeat(50);
  assert.equal(agreement(t, t), 1);
  assert.equal(agreement('你 好\n世界', '你好世界'), 1);
  assert.equal(agreement(t, `${t.slice(0, 40)}X${t.slice(41)}`), 0.99);
  assert.equal(agreement('', ''), 1);
  assert.equal(agreement('abc', ''), 0);
});

test('parseArgs and variantOptions', () => {
  const a = parseArgs(['--video', 'abcdefghijk', '--seconds', '120', '--variants', 'baseline,flash,device-1']);
  assert.deepEqual([a.video, a.seconds, a.variants], ['abcdefghijk', 120, ['baseline', 'flash', 'device-1']]);
  assert.throws(() => parseArgs(['--nope']), /不認得/);
  assert.deepEqual(variantOptions('baseline', 'm.bin', []), { model: 'm.bin', use_gpu: true, no_prints: true });
  assert.equal(variantOptions('flash', 'm.bin', []).flash_attn, true);
  assert.equal(variantOptions('noflash', 'm.bin', []).flash_attn, false);
  assert.equal(variantOptions('cpu', 'm.bin', []).use_gpu, false);
  assert.equal(variantOptions('device-3', 'm.bin', []).gpu_device, 3);
  assert.throws(() => variantOptions('x', 'm.bin', []), /不認得/);
});
