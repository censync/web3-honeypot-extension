import './helpers/polyfill-shim';

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { RegistrationManager } from '../src/background/RegistrationManager';
import type { ScriptingApi } from '../src/background/RegistrationManager';

const LOCAL_EXCLUDES = [
  '*://localhost/*',
  '*://*.localhost/*',
  '*://*.local/*',
  '*://127.0.0.1/*',
];

test('buildScripts registers a MAIN provider and an ISOLATED bridge on web pages', () => {
  const scripts = RegistrationManager.buildScripts([]);
  assert.equal(scripts.length, 2);

  const [provider, bridge] = scripts;
  assert.equal(provider.world, 'MAIN');
  assert.deepEqual(provider.js, ['src/page/index.js']);
  assert.equal(bridge.world, 'ISOLATED');
  assert.deepEqual(bridge.js, ['src/content/bridge.js']);
  for (const script of scripts) {
    assert.equal(script.runAt, 'document_start');
    // Only http(s); file://, ftp://, etc. are out of scope.
    assert.deepEqual(script.matches, ['http://*/*', 'https://*/*']);
    // With no whitelist, only the local patterns are excluded.
    assert.deepEqual(script.excludeMatches, LOCAL_EXCLUDES);
  }
});

test('buildScripts excludes the whitelist and local hosts', () => {
  const scripts = RegistrationManager.buildScripts([
    'app.uniswap.org',
    'example.com',
  ]);
  for (const script of scripts) {
    assert.deepEqual(script.excludeMatches, [
      '*://app.uniswap.org/*',
      '*://example.com/*',
      ...LOCAL_EXCLUDES,
    ]);
  }
});

test('sync serializes overlapping calls and is not wedged by a failure', async () => {
  const calls: string[] = [];
  let failNext = false;
  const api: ScriptingApi = {
    getRegisteredContentScripts: () => {
      calls.push('get');
      return Promise.resolve([]);
    },
    unregisterContentScripts: () => {
      calls.push('unregister');
      return Promise.resolve();
    },
    registerContentScripts: () => {
      calls.push('register');
      return failNext ? Promise.reject(new Error('boom')) : Promise.resolve();
    },
  };
  const manager = new RegistrationManager(api);

  // Overlapping syncs run strictly sequentially (no interleave).
  await Promise.all([manager.sync([]), manager.sync(['x.com'])]);
  assert.deepEqual(calls, ['get', 'register', 'get', 'register']);

  // A failed run rejects but does not wedge the chain.
  failNext = true;
  await assert.rejects(manager.sync([]));

  calls.length = 0;
  failNext = false;
  await manager.sync([]);
  assert.deepEqual(calls, ['get', 'register']);
});
