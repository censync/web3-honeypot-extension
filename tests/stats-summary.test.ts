import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  bumpSummary,
  dateKey,
  lastNDateKeys,
  summarize,
} from '../src/common/storage/statsSummary';
import type { StatsSummary } from '../src/common/storage/statsSummary';

const DAY = 86_400_000;
// A noon timestamp: ±1-day arithmetic stays on adjacent calendar dates even
// across a DST hour shift, so the cases below are timezone-independent.
const NOW = Date.UTC(2025, 5, 15, 12, 0, 0);
const RETENTION = 8;

test('lastNDateKeys returns n distinct, strictly descending day keys', () => {
  const keys = lastNDateKeys(NOW, RETENTION);
  assert.equal(keys.length, RETENTION);
  assert.equal(keys[0], dateKey(NOW));
  assert.equal(new Set(keys).size, RETENTION);
  for (let i = 1; i < keys.length; i += 1) {
    assert.ok(keys[i] < keys[i - 1], `${keys[i]} must precede ${keys[i - 1]}`);
  }
});

test('bumpSummary counts today and accumulates on repeat', () => {
  let summary = bumpSummary(undefined, NOW, RETENTION);
  assert.equal(summary.total, 1);
  assert.equal(summary.daily[dateKey(NOW)], 1);

  summary = bumpSummary(summary, NOW, RETENTION);
  assert.equal(summary.total, 2);
  assert.equal(summary.daily[dateKey(NOW)], 2);
});

test('bumpSummary prunes buckets beyond the retention window but keeps total', () => {
  const oldKey = dateKey(NOW - 20 * DAY);
  let summary = bumpSummary(undefined, NOW - 20 * DAY, RETENTION);
  assert.equal(summary.daily[oldKey], 1);

  summary = bumpSummary(summary, NOW, RETENTION);
  assert.equal(summary.daily[oldKey], undefined); // pruned from the daily map
  assert.equal(summary.daily[dateKey(NOW)], 1);
  assert.equal(summary.total, 2); // all-time total still counts both
});

test('bumpSummary does not mutate its input', () => {
  const before: StatsSummary = { total: 0, daily: {} };
  const after = bumpSummary(before, NOW, RETENTION);
  assert.equal(before.total, 0);
  assert.deepEqual(before.daily, {});
  assert.notEqual(after, before);
});

test('summarize derives today, week (rolling 7 days), and total', () => {
  // offset 7d is kept by retention(8) but lies outside the 7-day week window.
  let summary = bumpSummary(undefined, NOW - 7 * DAY, RETENTION);
  summary = bumpSummary(summary, NOW - 3 * DAY, RETENTION);
  summary = bumpSummary(summary, NOW, RETENTION);
  summary = bumpSummary(summary, NOW, RETENTION);

  const result = summarize(summary, NOW);
  assert.equal(result.today, 2);
  assert.equal(result.week, 3); // today(2) + 3d-ago(1); 7d-ago excluded
  assert.equal(result.total, 4); // every recorded event
});
