import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_WHITELIST } from '../src/common/default-whitelist';

/** Strict bare-hostname shape (labels start/end alphanumeric; alpha TLD). */
const HOST =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

test('default whitelist has no duplicate hosts', () => {
  const unique = new Set(DEFAULT_WHITELIST);
  assert.equal(unique.size, DEFAULT_WHITELIST.length);
});

test('default whitelist entries are bare lowercase hostnames', () => {
  assert.ok(DEFAULT_WHITELIST.length > 100);
  for (const host of DEFAULT_WHITELIST) {
    // A malformed entry (scheme/path/port/uppercase) would be a silent yield bug.
    assert.ok(!/[A-Z]|:|\/|\s/.test(host), `dirty host: ${host}`);
    assert.ok(HOST.test(host), `invalid host: ${host}`);
  }
});

/**
 * Hosts that were once listed but are now controlled by someone else (re-registered,
 * parked, redirected to an unrelated brand) or never belonged to the project. They
 * must never come back: whitelisting one silences the honeypot on a stranger.
 */
const KNOWN_BAD_HOSTS = [
  'satellite.money', // ex-Axelar bridge UI; domain re-registered 2026-06-18
  'baseswap.fi', // re-registered 2026-08-30, parked
  'syrup.fi', // sunset by Maple, re-registered 2026-06-05
  'dojo.trading', // re-registered 2026-03-11
  'betswirl.com', // redirects to an unrelated casino brand
  'app.resolv.finance', // unrelated "Resolv" product; Resolv Labs is app.resolv.xyz
  'app.blackholedex.xyz', // unregistered; Blackhole is blackhole.xyz
  'launchpad.kommunitas.us', // unregistered; Kommunitas is kommunitas.net
];

test('default whitelist excludes known hijacked / wrong-owner hosts', () => {
  for (const host of KNOWN_BAD_HOSTS) {
    assert.ok(!DEFAULT_WHITELIST.includes(host), `must not trust ${host}`);
  }
});

test('apex hosts that canonically redirect to www are listed in their www form', () => {
  // Exact-host matching: listing only the apex leaves the landing page monitored.
  for (const host of ['www.binance.com', 'www.coinbase.com', 'www.okx.com']) {
    assert.ok(DEFAULT_WHITELIST.includes(host), `missing ${host}`);
  }
});
