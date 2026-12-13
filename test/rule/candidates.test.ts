import assert from 'node:assert/strict';
import { test } from 'vitest';
import { fillNumbers, moveCandidate, nextNumber, validNumber } from '#lib/rule/candidates.ts';

const row = (name: string, number: number | string | null) => ({ name, number });

test('only whole numbers from 1 to 99 count as a number', () => {
  assert.equal(validNumber(3), 3);
  assert.equal(validNumber('12'), 12);
  for (const v of ['', null, undefined, 0, 100, 1.5, 'x']) assert.equal(validNumber(v as never), null);
});

test('the next number is the smallest one nobody uses', () => {
  assert.equal(nextNumber([]), 1);
  assert.equal(nextNumber([1, 2, 4]), 3);
  assert.equal(nextNumber(['2', '', null]), 1);
  assert.equal(nextNumber(Array.from({ length: 99 }, (_, i) => i + 1)), null);
});

test('rows without a number get one in row order, and the others stay', () => {
  const out = fillNumbers([row('甲', ''), row('乙', 2), row('丙', null), row('丁', '')]);
  assert.deepEqual(
    out.map((r) => r.number),
    [1, 2, 3, 4],
  );
});

test('moving a row gives the numbers out again in the new order', () => {
  const out = moveCandidate([row('甲', 1), row('乙', 2), row('丙', 3)], 2, 0);
  assert.deepEqual(
    out.map((r) => [r.name, r.number]),
    [
      ['丙', 1],
      ['甲', 2],
      ['乙', 3],
    ],
  );
});

test('numbers that are not 1, 2, 3 are kept as a set', () => {
  const out = moveCandidate([row('甲', 3), row('乙', 5), row('丙', 7)], 0, 2);
  assert.deepEqual(
    out.map((r) => [r.name, r.number]),
    [
      ['乙', 3],
      ['丙', 5],
      ['甲', 7],
    ],
  );
});

test('rows without a number are numbered by the move; a move to the same place or out of range changes nothing', () => {
  const rows = [row('甲', ''), row('乙', ''), row('丙', null)];
  assert.deepEqual(
    moveCandidate(rows, 0, 1).map((r) => [r.name, r.number]),
    [
      ['乙', 1],
      ['甲', 2],
      ['丙', 3],
    ],
  );
  assert.equal(moveCandidate(rows, 1, 1), rows);
  assert.equal(moveCandidate(rows, 0, 5), rows);
});
