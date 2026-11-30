import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posterLink, readPoster } from '../js/poster.js';

const poster = { text: 'ഭൂമി', font: 'Manjari', size: 'instagram', bg: '#4a1a1f', ink: '#f4e9d8', accent: '#c9a25a' };

test('a poster link round-trips through the url', () => {
  const url = new URL(posterLink(poster));
  assert.equal(url.origin + url.pathname, 'https://kalkandam.in/connect');
  assert.equal(url.hash, '#make');
  assert.deepEqual(readPoster(url.searchParams), poster);
});

test('bad colours, sizes and long text are dropped or trimmed', () => {
  const read = readPoster(new URLSearchParams('text=' + 'ക'.repeat(300) + '&size=giant&bg=red&ink=zzz&accent=12345g'));
  assert.equal(read.text.length, 200);
  assert.equal(read.size, undefined);
  assert.equal(read.bg, undefined);
  assert.equal(read.ink, undefined);
  assert.equal(read.accent, undefined);
});

test('no params means no poster', () => {
  assert.equal(readPoster(new URLSearchParams('')), null);
});
