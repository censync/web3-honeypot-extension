import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TabIndicator } from '../src/background/TabIndicator';
import type { BadgeView, VisitLookup } from '../src/background/TabIndicator';
import type { ConfigSource } from '../src/common/storage/ConfigRepository';
import type { StatRecord } from '../src/common/storage/StatsRepository';
import { emptyKindCounts } from '../src/common/storage/StatsRepository';
import { CONFIG } from '../src/common/config';

type Painted = { tabId: number; color: string | null };

class SpyView implements BadgeView {
  last: Painted | null = null;

  set(tabId: number, color: string): Promise<void> {
    this.last = { tabId, color };
    return Promise.resolve();
  }

  clear(tabId: number): Promise<void> {
    this.last = { tabId, color: null };
    return Promise.resolve();
  }
}

function configWith(whitelist: string[]): ConfigSource {
  return { get: () => Promise.resolve({ ...CONFIG.defaults, whitelist }) };
}

function statsWith(records: Record<string, number>): VisitLookup {
  return {
    get: (host: string): Promise<StatRecord | undefined> => {
      const visits = records[host];
      if (visits === undefined) {
        return Promise.resolve(undefined);
      }
      return Promise.resolve({
        host,
        firstSeen: 1,
        lastSeen: 1,
        visits,
        kinds: emptyKindCounts(),
      });
    },
  };
}

const TAB = 3;

test('refresh paints green for a whitelisted host', async () => {
  const view = new SpyView();
  const ind = new TabIndicator(
    configWith(['app.uniswap.org']),
    statsWith({}),
    view
  );
  await ind.refresh(TAB, 'https://app.uniswap.org/swap');
  assert.deepEqual(view.last, { tabId: TAB, color: CONFIG.indicator.trusted });
});

test('refresh paints red on a first-visit prober, orange on repeats', async () => {
  const view = new SpyView();
  const ind = new TabIndicator(
    configWith([]),
    statsWith({ 'first.com': 1, 'repeat.com': 4 }),
    view
  );
  await ind.refresh(TAB, 'https://first.com/');
  assert.deepEqual(view.last, {
    tabId: TAB,
    color: CONFIG.indicator.firstProbe,
  });
  await ind.refresh(TAB, 'https://repeat.com/');
  assert.deepEqual(view.last, {
    tabId: TAB,
    color: CONFIG.indicator.repeatProbe,
  });
});

test('refresh clears for never-probed, local, and hostless tabs', async () => {
  const view = new SpyView();
  const ind = new TabIndicator(configWith([]), statsWith({}), view);
  for (const url of [
    'https://clean.com/',
    'http://localhost/',
    'about:blank',
    undefined,
  ]) {
    await ind.refresh(TAB, url);
    assert.deepEqual(view.last, { tabId: TAB, color: null }, String(url));
  }
});

test('a whitelisted host wins even if it somehow has a record', async () => {
  const view = new SpyView();
  const ind = new TabIndicator(
    configWith(['trusted.com']),
    statsWith({ 'trusted.com': 9 }),
    view
  );
  await ind.refresh(TAB, 'https://trusted.com/');
  assert.deepEqual(view.last, { tabId: TAB, color: CONFIG.indicator.trusted });
});

test('onProbe colors by count (red first, orange after)', async () => {
  const view = new SpyView();
  const ind = new TabIndicator(configWith([]), statsWith({}), view);
  await ind.onProbe(TAB, 1);
  assert.deepEqual(view.last, {
    tabId: TAB,
    color: CONFIG.indicator.firstProbe,
  });
  await ind.onProbe(TAB, 2);
  assert.deepEqual(view.last, {
    tabId: TAB,
    color: CONFIG.indicator.repeatProbe,
  });
});
