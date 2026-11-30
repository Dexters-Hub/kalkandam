import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inSeason } from '../js/festive.js';

const on = (iso) => inSeason(new Date(`${iso}T12:00:00`));

test('christmas season runs from 25 november to 6 january', () => {
  assert.equal(on('2026-11-24'), false);
  assert.equal(on('2026-11-25'), true);
  assert.equal(on('2026-12-25'), true);
  assert.equal(on('2026-12-31'), true);
  assert.equal(on('2027-01-06'), true);
  assert.equal(on('2027-01-07'), false);
  assert.equal(on('2027-07-15'), false);
});

import { moment } from '../js/festive.js';

const at = (iso) => moment(new Date(iso));

test('part of the day follows the local clock', () => {
  assert.equal(at('2026-12-10T07:00:00').part, 'morning');
  assert.equal(at('2026-12-10T13:00:00').part, 'afternoon');
  assert.equal(at('2026-12-10T18:30:00').part, 'evening');
  assert.equal(at('2026-12-10T23:00:00').part, 'night');
  assert.equal(at('2026-12-10T03:00:00').part, 'night');
});

test('greeting counts down to christmas, then wishes the day', () => {
  assert.match(at('2026-12-01T10:00:00').greeting, /ക്രിസ്മസിന് 24 ദിവസം/);
  assert.match(at('2026-12-24T10:00:00').greeting, /ക്രിസ്മസ് രാവ്/);
  assert.match(at('2026-12-25T10:00:00').greeting, /ക്രിസ്മസ് ആശംസകൾ/);
  assert.match(at('2026-12-28T10:00:00').greeting, /ക്രിസ്മസ് ആശംസകൾ/);
  assert.match(at('2027-01-01T10:00:00').greeting, /പുതുവത്സരാശംസകൾ/);
  assert.match(at('2026-12-10T07:00:00').greeting, /^സുപ്രഭാതം/);
  assert.match(at('2026-12-10T22:00:00').greeting, /^ശുഭരാത്രി/);
});

test('nights snow harder and storm more often than mornings', () => {
  const morning = at('2026-12-10T08:00:00').weather;
  const night = at('2026-12-10T22:00:00').weather;
  assert.ok(night.density > morning.density);
  assert.ok(night.calm[1] < morning.calm[1]);
  assert.ok(at('2026-12-24T22:00:00').weather.density > night.density);
});
