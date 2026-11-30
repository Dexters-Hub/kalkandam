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
