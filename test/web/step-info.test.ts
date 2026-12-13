import { expect, test } from 'vitest';
import {
  analyzeInfo,
  classifierOf,
  exchangeEstimateText,
  redoExchangesInfo,
  speakersInfo,
  splitStatus,
  summaryInfo,
} from '#lib/web/step-info.ts';
import { whoOf } from '#lib/web/util.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';

const candidates = [{ id: 'c1', number: 1, name: '甲' }];
const who = (id: string) => whoOf(candidates, id);
const s = (idx: number, speaker: string, text = '一段夠長的發言內容。'): Sentence => ({
  id: `s${idx}`,
  idx,
  speaker,
  start: idx,
  end: idx + 1,
  text,
  cue: idx,
});
const sents = [s(0, 'trimmed'), s(1, 'mod'), s(2, 'c1'), s(3, 'c1'), s(4, 'mod')];

test('splitStatus: running, error, the sample, a warning, found candidates, none found', () => {
  const base = { splitText: '等待中', fixed: false, warning: null, candidates: 2 };
  expect(splitStatus({ ...base, split: { state: 'running', error: '' } })).toBe('等待中');
  expect(splitStatus({ ...base, split: { state: 'error', error: '壞了' } })).toBe('壞了');
  expect(splitStatus({ ...base, split: { state: 'ok', error: '' }, fixed: true })).toBe(
    '範例資料自帶候選人和講者標記。',
  );
  expect(splitStatus({ ...base, split: { state: 'ok', error: '' }, warning: '注意' })).toBe('注意');
  expect(splitStatus({ ...base, split: { state: 'ok', error: '' } })).toBe('找到 2 位候選人。');
  expect(splitStatus({ ...base, split: { state: 'ok', error: '' }, candidates: 0 })).toBe(
    '沒有找到候選人，請自己加入。',
  );
  expect(splitStatus({ ...base, split: { state: 'idle', error: '' } })).toBe('');
});

test('analyzeInfo counts the candidate units, the others and the skipped ones; it waits for the speakers', () => {
  const info = analyzeInfo({
    split: 'ok',
    sents,
    candIds: new Set(['c1']),
    contextBefore: 4,
    exchangeModel: null,
    who,
  });
  expect(info.items).toBe(2);
  expect(info.counts).toBe('候選人發言共 2 句，主持人等其他 2 句不分析，略過的內容 1 句也不分析。');
  expect(info.text.startsWith(info.counts)).toBe(true);
  expect(
    analyzeInfo({ split: 'running', sents: [], candIds: new Set(), contextBefore: 4, exchangeModel: null, who }).text,
  ).toBe('講者切分完成後才能分析。');
  expect(
    analyzeInfo({ split: 'idle', sents: [], candIds: new Set(), contextBefore: 4, exchangeModel: null, who }).items,
  ).toBe(0);
});

test('the exchange estimates are empty without an exchange model and never count skipped units', () => {
  expect(exchangeEstimateText(sents, null)).toBe('');
  expect(redoExchangesInfo([], 'x/y')).toBe('');
  const withModel = exchangeEstimateText(sents, 'anthropic/claude-haiku-4.5');
  expect(withModel).not.toBe('');
  expect(exchangeEstimateText([...sents, s(9, 'trimmed', '很長'.repeat(5000))], 'anthropic/claude-haiku-4.5')).toBe(
    withModel,
  );
  expect(redoExchangesInfo(sents, 'anthropic/claude-haiku-4.5')).toBe(`只重做交鋒分析${withModel}`);
});

test('the exchange estimate counts turns like the server: a skipped unit ends a turn', () => {
  const m = 'anthropic/claude-haiku-4.5';
  const split = [s(0, 'c1'), s(1, 'trimmed'), s(2, 'c1')]; // 甲、略過、甲：伺服器送兩次請求
  const two = [s(0, 'c1'), s(2, 'mod')];
  expect(exchangeEstimateText(split, m)).toBe(exchangeEstimateText(two, m));
});

test('speakersInfo and summaryInfo give the counts the cards show', () => {
  expect(
    speakersInfo({ cues: [{ start: 0, end: 1, text: '你好' }], marks: 3, turns: 4, model: null }).startsWith(
      '3 個換人點、4 輪發言。重新建議',
    ),
  ).toBe(true);
  const label = (fn: string): Label => ({ function: fn, topic: 'policy' }) as Label;
  const info = summaryInfo({
    sentences: sents,
    labels: new Map([
      ['s2', label('acclaim')],
      ['s3', label('attack')],
    ]),
    overrides: new Map(),
    candidates,
    model: null,
  });
  expect(info.counts).toBe('1 位候選人共 1 句政見句子。');
});

test('the classifier of an analysis: mock mode or a sample without the Jev key is mock, no key is none', () => {
  expect(classifierOf(null, false)).toBe('jev');
  expect(classifierOf({ mode: 'mock', jevKey: true }, false)).toBe('mock');
  expect(classifierOf({ mode: 'jev', jevKey: false }, true)).toBe('mock');
  expect(classifierOf({ mode: 'jev', jevKey: true }, true)).toBe('jev');
  expect(classifierOf({ mode: 'jev', jevKey: false }, false)).toBe('none');
});

test('analyzeInfo gives no Jev estimate for a mock classification, and no estimate without a classifier', () => {
  const p = { split: 'ok' as const, sents, candIds: new Set(['c1']), contextBefore: 4, exchangeModel: null, who };
  expect(analyzeInfo(p).estimate).toContain('粗估');
  expect(analyzeInfo({ ...p, classifier: 'mock' }).estimate).toBe('的分類是模擬的（沒有用 Jev），不花費用。');
  expect(analyzeInfo({ ...p, classifier: 'none' }).estimate).toBe('');
});
