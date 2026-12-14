import { test } from 'node:test';
import assert from 'node:assert/strict';

import { InstallService } from '../src/background/InstallService';
import { CONFIG } from '../src/common/config';
import type { HoneypotConfig } from '../src/common/config';
import { DEFAULT_WHITELIST } from '../src/common/default-whitelist';
import { MemoryStorage } from './helpers/memory-storage';

async function storedConfig(
  storage: MemoryStorage
): Promise<HoneypotConfig | undefined> {
  return storage.get<HoneypotConfig>(CONFIG.storageKeys.local.config);
}

test('actualize seeds the default config + curated whitelist on a fresh install', async () => {
  const storage = new MemoryStorage();
  await new InstallService(storage).actualize();

  const config = await storedConfig(storage);
  assert.ok(config);
  assert.deepEqual(config.whitelist, [...DEFAULT_WHITELIST]);
  assert.deepEqual(config.customWhitelist, []);
  assert.equal(config.notificationLevel, CONFIG.defaults.notificationLevel);
  assert.deepEqual(config.accounts, CONFIG.defaults.accounts);
  assert.equal(config.theme, CONFIG.defaults.theme);
});

test('an update re-derives the defaults and keeps every user choice', async () => {
  const storage = new MemoryStorage();
  const existing: HoneypotConfig = {
    notificationLevel: 'notice',
    // `dropped.example` was a default in an older release; `mine.example` is
    // the user's own host.
    whitelist: ['dropped.example', 'keep.example', 'mine.example'],
    customWhitelist: ['mine.example'],
    accounts: {
      ...CONFIG.defaults.accounts,
      evm: '0x1111111111111111111111111111111111111111',
    },
    theme: 'dark',
  };
  await storage.set(CONFIG.storageKeys.local.config, existing);

  await new InstallService(storage, [
    'keep.example',
    'new.example',
  ]).actualize();

  const config = await storedConfig(storage);
  assert.deepEqual(config?.whitelist, [
    'keep.example',
    'new.example',
    'mine.example',
  ]);
  assert.deepEqual(config?.customWhitelist, ['mine.example']);
  assert.equal(config?.notificationLevel, 'notice');
  assert.equal(config?.theme, 'dark');
  assert.equal(
    config?.accounts.evm,
    '0x1111111111111111111111111111111111111111'
  );
});

test('reconcile folds a custom host that became a default into the defaults', () => {
  const config = InstallService.reconcile(
    { whitelist: ['a.example', 'b.example'], customWhitelist: ['b.example'] },
    ['a.example', 'b.example']
  );
  assert.deepEqual(config.whitelist, ['a.example', 'b.example']);
  assert.deepEqual(config.customWhitelist, []);
});

test('reconcile drops retired fields and fills new account namespaces', () => {
  const legacy = {
    notificationLevel: 'silent',
    telemetryConsent: true, // a retired setting
    whitelist: [],
    customWhitelist: [],
    accounts: { evm: '0x2222222222222222222222222222222222222222' },
    theme: 'light',
  } as unknown as Partial<HoneypotConfig>;

  const config = InstallService.reconcile(legacy, []);
  assert.deepEqual(Object.keys(config).sort(), [
    'accounts',
    'customWhitelist',
    'notificationLevel',
    'theme',
    'whitelist',
  ]);
  assert.deepEqual(config.accounts, {
    ...CONFIG.defaults.accounts,
    evm: '0x2222222222222222222222222222222222222222',
  });
});

test('actualize removes storage keys of retired features', async () => {
  const storage = new MemoryStorage();
  await storage.set('instance_id', 'old-pseudonymous-id');
  await new InstallService(storage).actualize();
  assert.equal(await storage.get('instance_id'), undefined);
});
