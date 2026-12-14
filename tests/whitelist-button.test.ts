import { test } from 'node:test';
import assert from 'node:assert/strict';

import { addToWhitelistKind } from '../src/popup/whitelistButton';

test('add: a probed, non-local, non-trusted site is actionable', () => {
  assert.equal(
    addToWhitelistKind({
      host: 'evil.example.com',
      whitelisted: false,
      hasDetection: true,
    }),
    'add'
  );
});

test('none: no addressable host', () => {
  assert.equal(
    addToWhitelistKind({ host: null, whitelisted: false, hasDetection: true }),
    'none'
  );
});

test('local: local hosts are never actionable, even with a detection', () => {
  for (const host of ['localhost', '127.0.0.1', '192.168.1.5', 'intranet']) {
    assert.equal(
      addToWhitelistKind({ host, whitelisted: false, hasDetection: true }),
      'local',
      host
    );
  }
});

test('whitelisted: an already-trusted site is not actionable', () => {
  assert.equal(
    addToWhitelistKind({
      host: 'app.uniswap.org',
      whitelisted: true,
      hasDetection: true,
    }),
    'whitelisted'
  );
});

test('no-detection: a real site that has not probed is not actionable', () => {
  assert.equal(
    addToWhitelistKind({
      host: 'example.com',
      whitelisted: false,
      hasDetection: false,
    }),
    'no-detection'
  );
});
