import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  StatsRepository,
  foldProbe,
  emptyKindCounts,
} from '../src/common/storage/StatsRepository';
import { summarize } from '../src/common/storage/statsSummary';
import { MemoryStorage } from './helpers/memory-storage';

// Convenience: record one full first-of-load probe of a kind.
function visit(
  repo: StatsRepository,
  host: string,
  now: number,
  kind: Parameters<StatsRepository['record']>[1] = 'presence'
): Promise<unknown> {
  return repo.record(host, kind, true, now);
}

// --- emptyKindCounts / foldProbe (pure aggregation) ---

test('emptyKindCounts has every taxonomy kind at zero', () => {
  assert.deepEqual(emptyKindCounts(), {
    presence: 0,
    address: 0,
    chainId: 0,
    signature: 0,
    transaction: 0,
    other: 0,
  });
});

test('foldProbe creates a record for a new host (visit + kind = 1)', () => {
  const rec = foldProbe(undefined, 'example.com', 'address', true, 100);
  assert.equal(rec.host, 'example.com');
  assert.equal(rec.firstSeen, 100);
  assert.equal(rec.lastSeen, 100);
  assert.equal(rec.visits, 1);
  assert.equal(rec.kinds.address, 1);
  assert.equal(rec.kinds.presence, 0);
});

test('a second kind in the same load bumps the kind, not visits', () => {
  let rec = foldProbe(undefined, 'a.com', 'presence', true, 1);
  rec = foldProbe(rec, 'a.com', 'address', false, 5);
  assert.equal(rec.visits, 1);
  assert.equal(rec.lastSeen, 5);
  assert.equal(rec.kinds.presence, 1);
  assert.equal(rec.kinds.address, 1);
});

test('a new load (firstThisLoad) bumps visits and keeps firstSeen', () => {
  let rec = foldProbe(undefined, 'a.com', 'presence', true, 1);
  rec = foldProbe(rec, 'a.com', 'presence', true, 9);
  assert.equal(rec.firstSeen, 1);
  assert.equal(rec.lastSeen, 9);
  assert.equal(rec.visits, 2);
  assert.equal(rec.kinds.presence, 2);
});

test('foldProbe does not mutate the previous record', () => {
  const first = foldProbe(undefined, 'a.com', 'presence', true, 1);
  const second = foldProbe(first, 'a.com', 'address', true, 2);
  assert.equal(first.visits, 1);
  assert.equal(first.kinds.address, 0);
  assert.equal(second.visits, 2);
  assert.equal(second.kinds.address, 1);
  assert.notEqual(first, second);
  assert.notEqual(first.kinds, second.kinds);
});

// --- StatsRepository (persistence + LRU index) ---

test('record persists a host and lists it in the index', async () => {
  const repo = new StatsRepository(new MemoryStorage());
  await visit(repo, 'a.com', 1);
  assert.deepEqual(await repo.hosts(), ['a.com']);
  assert.equal((await repo.getAll())['a.com'].visits, 1);
});

test('re-recording the newest host keeps the index stable and bumps visits', async () => {
  const repo = new StatsRepository(new MemoryStorage(), 5);
  await visit(repo, 'a.com', 1);
  await visit(repo, 'a.com', 2);
  assert.deepEqual(await repo.hosts(), ['a.com']);
  assert.equal((await repo.getAll())['a.com'].visits, 2);
});

test('record evicts the least-recently-used host beyond the cap', async () => {
  const repo = new StatsRepository(new MemoryStorage(), 2);
  await visit(repo, 'a.com', 1);
  await visit(repo, 'b.com', 2);
  await visit(repo, 'c.com', 3);
  assert.deepEqual(await repo.hosts(), ['b.com', 'c.com']);
  assert.deepEqual(Object.keys(await repo.getAll()), ['b.com', 'c.com']);
});

test('recording a host promotes it to most-recently-used', async () => {
  const repo = new StatsRepository(new MemoryStorage(), 2);
  await visit(repo, 'a.com', 1);
  await visit(repo, 'b.com', 2);
  await visit(repo, 'a.com', 3);
  await visit(repo, 'c.com', 4);
  assert.deepEqual(await repo.hosts(), ['a.com', 'c.com']);
});

test('clear removes records, the index, and the summary', async () => {
  const repo = new StatsRepository(new MemoryStorage());
  await visit(repo, 'a.com', 1);

  await repo.clear();
  assert.deepEqual(await repo.hosts(), []);
  assert.deepEqual(await repo.getAll(), {});
  assert.deepEqual(await repo.getSummary(), { total: 0, daily: {} });
});

test('concurrent records to different hosts all land in the index', async () => {
  const repo = new StatsRepository(new MemoryStorage());
  await Promise.all([
    visit(repo, 'a.com', 1),
    visit(repo, 'b.com', 2),
    visit(repo, 'c.com', 3),
  ]);
  assert.deepEqual([...(await repo.hosts())].sort(), [
    'a.com',
    'b.com',
    'c.com',
  ]);
});

test('get returns a single host record or undefined', async () => {
  const repo = new StatsRepository(new MemoryStorage());
  await repo.record('a.com', 'chainId', true, 1);
  const rec = await repo.get('a.com');
  assert.equal(rec?.visits, 1);
  assert.equal(rec?.kinds.chainId, 1);
  assert.equal(await repo.get('absent.com'), undefined);
});

test('getSummary is empty before any probe', async () => {
  const repo = new StatsRepository(new MemoryStorage());
  assert.deepEqual(await repo.getSummary(), { total: 0, daily: {} });
});

test('the summary counts visits (loads), not per-kind probes', async () => {
  const repo = new StatsRepository(new MemoryStorage());
  const now = Date.UTC(2025, 5, 15, 12, 0, 0);
  // One load on a.com that touches two kinds: first probe counts, second does not.
  await repo.record('a.com', 'presence', true, now);
  await repo.record('a.com', 'address', false, now);
  // A separate load on b.com.
  await repo.record('b.com', 'presence', true, now);
  const result = summarize(await repo.getSummary(), now);
  assert.equal(result.today, 2);
  assert.equal(result.total, 2);
});
