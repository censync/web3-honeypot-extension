import './helpers/polyfill-shim';

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TrustRequestHandler } from '../src/background/TrustRequestHandler';
import type { TrustPrompt } from '../src/background/TrustRequestHandler';
import { parseTrustHash, trustHash } from '../src/common/trustLink';

class SpyPrompt implements TrustPrompt {
  readonly opened: { host: string; openerTabId: number | undefined }[] = [];

  open(host: string, openerTabId: number | undefined): Promise<void> {
    this.opened.push({ host, openerTabId });
    return Promise.resolve();
  }
}

test('trust hash round-trips a host and rejects anything else', () => {
  assert.equal(
    parseTrustHash(trustHash('evil.example.com')),
    'evil.example.com'
  );
  assert.equal(parseTrustHash('#trust=App.Example.COM'), 'app.example.com');
  for (const bad of [
    '',
    '#',
    '#trust=',
    '#trust=localhost',
    '#trust=a%2Fb.com',
    '#trust=%E0%A4%A',
    '#x=evil.com',
  ]) {
    assert.equal(parseTrustHash(bad), null, bad);
  }
});

test('a trust request opens the prompt for the sender tab host, not page data', async () => {
  const prompt = new SpyPrompt();
  const handler = new TrustRequestHandler(prompt);
  await handler.handle(
    { type: 'trust-request', host: 'attacker-chosen.example' },
    {
      url: 'https://evil.example.com/x',
      tab: { id: 9, url: 'https://evil.example.com/x' },
    }
  );
  assert.deepEqual(prompt.opened, [
    { host: 'evil.example.com', openerTabId: 9 },
  ]);
});

test('other messages, local tabs and tab-less senders open nothing', async () => {
  const prompt = new SpyPrompt();
  const handler = new TrustRequestHandler(prompt);
  await handler.handle(
    { type: 'probe' },
    { tab: { id: 1, url: 'https://x.example.com/' } }
  );
  await handler.handle(
    { type: 'trust-request' },
    { tab: { id: 1, url: 'http://192.168.1.5/' } }
  );
  await handler.handle(
    { type: 'trust-request' },
    { url: 'https://x.example.com/' }
  );
  assert.deepEqual(prompt.opened, []);
});
