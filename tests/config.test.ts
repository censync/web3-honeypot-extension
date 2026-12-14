import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/common/config';
import type { WalletNamespace } from '../src/common/config';

test('emulated wallet ids are unique', () => {
  const ids = CONFIG.emulatedWallets.map((wallet) => wallet.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every EVM wallet announces an EIP-6963 identity', () => {
  const evmWallets = CONFIG.emulatedWallets.filter(
    (wallet) => wallet.namespace === 'evm'
  );
  assert.ok(evmWallets.length > 0);
  for (const wallet of evmWallets) {
    assert.ok(wallet.eip6963, `${wallet.id} must have eip6963 info`);
    assert.ok(wallet.eip6963.rdns.includes('.'), 'rdns must be reverse-DNS');
    assert.ok(
      wallet.eip6963.icon.startsWith('data:'),
      'icon must be a data URI'
    );
  }
});

test('stats cap is a positive integer', () => {
  assert.ok(Number.isInteger(CONFIG.stats.maxHosts));
  assert.ok(CONFIG.stats.maxHosts > 0);
});

test('every namespace has an address family and a default account slot', () => {
  const families = Object.keys(CONFIG.addressFamilies).sort();
  const accounts = Object.keys(CONFIG.defaults.accounts).sort();
  assert.deepEqual(families, accounts);

  // Every emulated wallet's namespace must have a declared address family.
  for (const wallet of CONFIG.emulatedWallets) {
    assert.ok(
      wallet.namespace in CONFIG.addressFamilies,
      `${wallet.namespace} must have an address family`
    );
  }

  // And every address slot must be backed by at least one emulated wallet, so
  // no namespace can carry a fake address that nothing ever reports.
  const namespaces = new Set(CONFIG.emulatedWallets.map((w) => w.namespace));
  for (const namespace of Object.keys(CONFIG.addressFamilies)) {
    assert.ok(
      namespaces.has(namespace as WalletNamespace),
      `${namespace} address slot must have an emulated wallet`
    );
  }
});
