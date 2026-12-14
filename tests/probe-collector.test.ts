import './helpers/polyfill-shim';

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ProbeCollector } from '../src/background/ProbeCollector';
import type {
  ProbeSender,
  VisitObserver,
} from '../src/background/ProbeCollector';
import { StatsRepository } from '../src/common/storage/StatsRepository';
import type { ProbeRuntimeMessage } from '../src/common/messaging/messages';
import type { RequestKind } from '../src/common/config';
import { MemoryStorage } from './helpers/memory-storage';

class SpyObserver implements VisitObserver {
  readonly calls: { tabId: number; visits: number }[] = [];

  onProbe(tabId: number, visits: number): Promise<void> {
    this.calls.push({ tabId, visits });
    return Promise.resolve();
  }
}

/** A sender whose tab shows `tabUrl` (by default the probing frame's own URL). */
function sender(
  url: string | undefined,
  tabId: number | undefined,
  tabUrl: string | undefined = url
): ProbeSender {
  return {
    url,
    tab: tabId === undefined ? undefined : { id: tabId, url: tabUrl },
  };
}

function probeMessage(
  kind: RequestKind = 'presence',
  firstThisLoad = true
): ProbeRuntimeMessage {
  return { type: 'probe', kind, firstThisLoad };
}

test('handle records a typed probe and notifies the observer with tab + visits', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  const collector = new ProbeCollector(stats, observer);

  // Two separate loads of the same host -> visits 1 then 2 (red then orange dot).
  await collector.handle(
    probeMessage('address'),
    sender('https://evil.example.com/drain', 7),
    1000
  );
  await collector.handle(
    probeMessage('chainId'),
    sender('https://evil.example.com/x', 7),
    2000
  );

  const record = (await stats.getAll())['evil.example.com'];
  assert.equal(record.visits, 2);
  assert.equal(record.lastSeen, 2000);
  assert.equal(record.kinds.address, 1);
  assert.equal(record.kinds.chainId, 1);
  assert.deepEqual(observer.calls, [
    { tabId: 7, visits: 1 },
    { tabId: 7, visits: 2 },
  ]);
});

test('a second kind in the same load bumps the kind but not visits', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  const collector = new ProbeCollector(stats, observer);

  await collector.handle(
    probeMessage('presence', true),
    sender('https://x.io/', 4),
    10
  );
  await collector.handle(
    probeMessage('address', false),
    sender('https://x.io/', 4),
    11
  );

  const record = (await stats.getAll())['x.io'];
  assert.equal(record.visits, 1);
  assert.equal(record.kinds.presence, 1);
  assert.equal(record.kinds.address, 1);
  // The dot stays the same color (visits unchanged) across both probes.
  assert.deepEqual(observer.calls, [
    { tabId: 4, visits: 1 },
    { tabId: 4, visits: 1 },
  ]);
});

test('handle ignores non-probe and malformed messages', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  const collector = new ProbeCollector(stats, observer);
  await collector.handle({ type: 'other' }, sender('https://x.com', 7), 1);
  await collector.handle({ type: 'probe' }, sender('https://x.com', 7), 1); // missing kind/firstThisLoad
  await collector.handle(
    { type: 'probe', kind: 'bogus', firstThisLoad: true },
    sender('https://x.com', 7),
    1
  );
  assert.deepEqual(await stats.getAll(), {});
  assert.deepEqual(observer.calls, []);
});

test('handle ignores messages without a resolvable host', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  const collector = new ProbeCollector(stats, observer);
  await collector.handle(probeMessage(), sender(undefined, 7), 1);
  await collector.handle(probeMessage(), sender('about:blank', 7), 1);
  assert.deepEqual(await stats.getAll(), {});
  assert.deepEqual(observer.calls, []);
});

test('handle drops probes from local / non-routable hosts', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  const collector = new ProbeCollector(stats, observer);
  for (const url of [
    'http://localhost:3000/app',
    'http://127.0.0.1/app',
    'http://10.0.0.5/app',
    'http://192.168.1.10/app',
    'http://my-dapp.local/',
    'http://intranet/', // single-label host, no dot
  ]) {
    await collector.handle(probeMessage(), sender(url, 7), 1);
  }
  assert.deepEqual(await stats.getAll(), {});
  assert.deepEqual(observer.calls, []);
});

test('handle records the visit even when the sender has no tab id', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  await new ProbeCollector(stats, observer).handle(
    probeMessage(),
    sender('https://evil.example.com/', undefined),
    1
  );
  assert.equal((await stats.getAll())['evil.example.com'].visits, 1);
  assert.deepEqual(observer.calls, []); // no tab -> nothing to paint
});

test('an iframe probe is recorded for its own host but does not repaint the tab', async () => {
  const stats = new StatsRepository(new MemoryStorage());
  const observer = new SpyObserver();
  const collector = new ProbeCollector(stats, observer);

  // A third-party frame on a trusted page probes: stats for the frame host,
  // but the toolbar dot (which describes the top-level site) is left alone.
  await collector.handle(
    probeMessage(),
    sender('https://ads.example.net/frame', 3, 'https://app.uniswap.org/'),
    1
  );
  assert.equal((await stats.getAll())['ads.example.net'].visits, 1);
  assert.deepEqual(observer.calls, []);

  // A same-host frame (or the top frame itself) does repaint it.
  await collector.handle(
    probeMessage(),
    sender('https://evil.example.com/inner', 3, 'https://evil.example.com/'),
    2
  );
  assert.deepEqual(observer.calls, [{ tabId: 3, visits: 1 }]);
});
