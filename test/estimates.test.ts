// 粗估的常數對過 2026-11-06 TVBS 那場（逐字稿 28,975 字、92 輪）的實際花費
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { classifyEstimate, DEFAULT_TEXT_MODEL, formatEstimate, linkEstimate, replyJevEstimate, summaryEstimate, transcriptionCost, turnModelEstimate, unitSplitEstimate } from '../src/lib/shared/estimates.ts';

const near = (got: number | null, want: number, tol = 0.35) => assert.ok(got !== null && Math.abs(got - want) <= want * tol, `${got} ≈ ${want}`);

test('the estimates are near the measured costs of the TVBS debate', () => {
  near(turnModelEstimate(28975, DEFAULT_TEXT_MODEL).usd, 0.0097); // 量到 US$0.0097
  near(unitSplitEstimate(28975, 92, DEFAULT_TEXT_MODEL).usd, 0.03); // 量到約 US$0.03
  near(summaryEstimate(8500, 2, DEFAULT_TEXT_MODEL).usd, 0.0044); // 量到 US$0.0044（15,024 token 進、5,830 出）
  near(transcriptionCost(2 * 3600 + 8 * 60), 0.21); // 64 段約 2 小時 8 分，US$0.22
  near(linkEstimate(28975, 42, DEFAULT_TEXT_MODEL).usd, 0.072, 0.2); // 2026-11-08 量到 US$0.060（42 輪、53 個請求，逐字稿從快取讀），加上 2026-11-13 量到的討論點請求 US$0.012
});

test('with another model there is no price, only tokens; the text has the same shape as the analysis estimate', () => {
  const e = turnModelEstimate(28975, 'x/y');
  assert.equal(e.usd, null);
  assert.ok(e.tokens > 0);
  assert.match(formatEstimate(e), /^粗估約 \d+\.\d 萬 token。$/);
  assert.equal(formatEstimate({ tokens: 292000, usd: 0.012 }), '粗估約 29.2 萬 token，約 US$0.01。');
  assert.equal(formatEstimate({ tokens: 3000, usd: 0.001 }), '粗估約 0.3 萬 token，約 US$0.01 以下。');
  assert.equal(unitSplitEstimate(100, 0, DEFAULT_TEXT_MODEL).tokens, 0);
  assert.equal(linkEstimate(28975, 42, 'x/y').usd, null);
  assert.ok(linkEstimate(28975, 42, 'x/y').tokens > 1e6); // 每個請求都帶整場逐字稿
  assert.equal(linkEstimate(100, 0, DEFAULT_TEXT_MODEL).tokens, 0);
});

test('the classification estimate keeps the formula of the analysis page', () => {
  assert.deepEqual(classifyEstimate(1000, 10), { tokens: Math.round(1300 + 5200), usd: (6500 / 1e6) * 0.042 });
});

test('the Jev estimate of the reply passes: host units only, then with judgments and follow-ups; under US$0.01 for the TVBS sizes', () => {
  const host = replyJevEstimate(8000, 120, 0, 0);
  assert.equal(host.tokens, Math.round(8000 * 1.3 + 120 * 120));
  const all = replyJevEstimate(8000, 120, 60, 20);
  assert.equal(all.tokens, host.tokens + 60 * 1700 + 20 * 1800);
  assert.ok(all.usd! > host.usd! && all.usd! < 0.01);
  assert.equal(formatEstimate(replyJevEstimate(0, 0, 0, 0)), '粗估約 0.0 萬 token，約 US$0.01 以下。');
});
