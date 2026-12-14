import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ConfigRepository } from '../src/common/storage/ConfigRepository';
import { CONFIG } from '../src/common/config';
import { MemoryStorage } from './helpers/memory-storage';

test('get returns defaults when nothing is stored', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  assert.deepEqual(await repo.get(), CONFIG.defaults);
});

test('setNotificationLevel persists and merges over defaults', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  await repo.setNotificationLevel('notice');
  const config = await repo.get();
  assert.equal(config.notificationLevel, 'notice');
  assert.equal(config.theme, CONFIG.defaults.theme);
});

test('setAccount persists a per-namespace fake account, leaving others intact', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  await repo.setAccount('cosmos', 'cosmos1abc');
  const config = await repo.get();
  assert.equal(config.accounts.cosmos, 'cosmos1abc');
  // The EVM slot keeps its seeded default.
  assert.equal(config.accounts.evm, CONFIG.defaults.accounts.evm);
});

test('default theme is system', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  assert.equal((await repo.get()).theme, 'system');
});

test('setTheme persists the chosen theme', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  await repo.setTheme('dark');
  assert.equal((await repo.get()).theme, 'dark');
});

test('whitelist add is idempotent, tagged custom, and removable', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  await repo.addToWhitelist('example.com');
  await repo.addToWhitelist('example.com');
  const config = await repo.get();
  assert.deepEqual(config.whitelist, ['example.com']);
  assert.deepEqual(config.customWhitelist, ['example.com']);
  assert.equal((await repo.get()).whitelist.includes('example.com'), true);

  await repo.removeFromWhitelist('example.com');
  const after = await repo.get();
  assert.equal((await repo.get()).whitelist.includes('example.com'), false);
  assert.deepEqual(after.customWhitelist, []);
});

test('whitelist add normalizes the host to lower case', async () => {
  const repo = new ConfigRepository(new MemoryStorage());
  // A mixed-case entry would never match lower-cased probe hosts, silently
  // leaving the honeypot active on a "trusted" site.
  await repo.addToWhitelist('  App.Uniswap.ORG  ');
  assert.deepEqual((await repo.get()).whitelist, ['app.uniswap.org']);
  assert.equal((await repo.get()).whitelist.includes('app.uniswap.org'), true);
});

test('a seeded default host is protected from removal', async () => {
  const storage = new MemoryStorage();
  // Simulate a seeded install: the host is trusted but NOT in customWhitelist.
  await storage.set(CONFIG.storageKeys.local.config, {
    ...CONFIG.defaults,
    whitelist: ['app.uniswap.org'],
    customWhitelist: [],
  });
  const repo = new ConfigRepository(storage);

  await repo.removeFromWhitelist('app.uniswap.org');
  assert.equal((await repo.get()).whitelist.includes('app.uniswap.org'), true);
});

test('a host already trusted as a default is not re-tagged as custom', async () => {
  const storage = new MemoryStorage();
  await storage.set(CONFIG.storageKeys.local.config, {
    ...CONFIG.defaults,
    whitelist: ['app.uniswap.org'],
    customWhitelist: [],
  });
  const repo = new ConfigRepository(storage);

  await repo.addToWhitelist('app.uniswap.org');
  assert.deepEqual((await repo.get()).customWhitelist, []);
});

test('get fills an account namespace missing from an older stored config', async () => {
  const storage = new MemoryStorage();
  await storage.set(CONFIG.storageKeys.local.config, {
    accounts: { evm: '0x3333333333333333333333333333333333333333' },
  });
  const { accounts } = await new ConfigRepository(storage).get();
  assert.deepEqual(accounts, {
    ...CONFIG.defaults.accounts,
    evm: '0x3333333333333333333333333333333333333333',
  });
});
