'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { dayText, timeText } = require('../components/calendar/calendar-relative.js');

const now = new Date(2026, 11, 17, 10, 30, 40);

test('today is named', () => {
  assert.strictEqual(dayText('2026-12-17', now), 'Aujourd’hui');
  assert.strictEqual(dayText('2026-12-18', now), '');
});

test('a time less than an hour away is relative', () => {
  assert.strictEqual(timeText('2026-12-17', '11:00', now), 'dans 30 min');
  assert.strictEqual(timeText('2026-12-17', '10:20', now), 'il y a 10 min');
  assert.strictEqual(timeText('2026-12-17', '10:30', now), 'Maintenant');
  assert.strictEqual(timeText('2026-12-17', '11:30', now), '');
  assert.strictEqual(timeText('2026-12-18', '10:45', now), '');
});
