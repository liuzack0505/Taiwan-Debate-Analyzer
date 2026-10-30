import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseVideoId } from '../src/lib/server/youtube.ts';

test('parseVideoId reads watch, short, live, shorts and embed links and a bare id', () => {
  assert.equal(parseVideoId('https://www.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  assert.equal(parseVideoId('https://www.youtube.com/watch?v=abcdefghijk&t=30s'), 'abcdefghijk');
  assert.equal(parseVideoId('https://youtu.be/abcdefghijk'), 'abcdefghijk');
  assert.equal(parseVideoId('https://www.youtube.com/live/abcdefghijk?feature=share'), 'abcdefghijk');
  assert.equal(parseVideoId('https://www.youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
  assert.equal(parseVideoId('https://www.youtube.com/embed/abcdefghijk'), 'abcdefghijk');
  assert.equal(parseVideoId('  abcdefghijk  '), 'abcdefghijk');
});

test('parseVideoId returns null for anything that is not a video link', () => {
  assert.equal(parseVideoId(''), null);
  assert.equal(parseVideoId(undefined), null);
  assert.equal(parseVideoId('https://example.com/page'), null);
  assert.equal(parseVideoId('not a url'), null);
  assert.equal(parseVideoId('tooshort'), null);
});
