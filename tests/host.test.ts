import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  extractHost,
  hostMatchPattern,
  isHostname,
  isLocalHost,
} from '../src/common/util/host';

test('extractHost returns a lower-cased hostname without port', () => {
  assert.equal(
    extractHost('https://App.Example.com:8443/path?q=1'),
    'app.example.com'
  );
});

test('extractHost ignores the scheme', () => {
  assert.equal(extractHost('http://example.com'), 'example.com');
  assert.equal(extractHost('https://example.com'), 'example.com');
});

test('extractHost returns null for hostless or invalid URLs', () => {
  assert.equal(extractHost('about:blank'), null);
  assert.equal(extractHost('data:text/plain,hi'), null);
  assert.equal(extractHost('not a url'), null);
  assert.equal(extractHost(''), null);
});

test('hostMatchPattern covers all schemes and paths of an exact host', () => {
  assert.equal(hostMatchPattern('example.com'), '*://example.com/*');
});

test('isLocalHost flags single-label, loopback, and private hosts', () => {
  for (const host of [
    'localhost',
    'router', // single-label intranet name
    '[::1]', // bracketed IPv6 loopback (no dot)
    '::1',
    'myapp.local',
    'app.localhost',
    '127.0.0.1',
    '127.13.14.15',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
  ]) {
    assert.ok(isLocalHost(host), `${host} must be local`);
  }
});

test('isHostname accepts dotted lower-case hosts and rejects junk', () => {
  for (const host of ['example.com', 'app.uniswap.org', 'a.b.c.io']) {
    assert.ok(isHostname(host), `${host} must be valid`);
  }
  for (const bad of [
    'localhost', // single label, no dot
    'Example.com', // upper case
    'example.com/path', // path
    'http://example.com', // scheme
    'example.com:443', // port
    'example..com', // empty label
    '-example.com', // label starts with hyphen
    'example.123', // numeric TLD
    '',
  ]) {
    assert.equal(isHostname(bad), false, `${bad} must be invalid`);
  }
});

test('isLocalHost does not flag public hosts or near-private IPs', () => {
  for (const host of [
    'example.com',
    'app.uniswap.org',
    'etherscan.io',
    'notlocal.localhost.com', // .com suffix, not .localhost
    '8.8.8.8',
    '172.15.0.1', // just below the 172.16/12 block
    '172.32.0.1', // just above the 172.16/12 block
    '192.169.0.1', // not 192.168/16
    '11.0.0.1', // not 10/8
    '256.0.0.1', // not a valid octet
  ]) {
    assert.equal(isLocalHost(host), false, `${host} must not be local`);
  }
});
