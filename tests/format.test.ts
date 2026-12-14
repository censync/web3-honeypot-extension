import { test } from 'node:test';
import assert from 'node:assert/strict';

import { relativeTime } from '../src/ui/format';

const NOW = 1_000_000_000_000;

test('relativeTime buckets seconds/minutes/hours/days', () => {
  assert.equal(relativeTime(NOW, NOW), 'just now');
  assert.equal(relativeTime(NOW - 30_000, NOW), 'just now');
  assert.equal(relativeTime(NOW - 5 * 60_000, NOW), '5m ago');
  assert.equal(relativeTime(NOW - 3 * 3_600_000, NOW), '3h ago');
  assert.equal(relativeTime(NOW - 2 * 86_400_000, NOW), '2d ago');
});

test('relativeTime never returns a negative bucket for a future ts', () => {
  assert.equal(relativeTime(NOW + 5000, NOW), 'just now');
});
