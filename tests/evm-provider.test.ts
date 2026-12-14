import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createEvmProvider, dispatchRequest } from '../src/page/EvmProvider';
import type { ProviderConfig } from '../src/page/EvmProvider';
import type { ProbeEvent } from '../src/common/messaging/messages';

function accounts(
  overrides: Partial<ProviderConfig['accounts']> = {}
): ProviderConfig['accounts'] {
  return {
    evm: '0xabc',
    cosmos: '',
    starknet: '',
    bybit: '',
    bitget: '',
    solana: '',
    ...overrides,
  };
}

const config: ProviderConfig = {
  chainId: '0x1',
  netVersion: '1',
  accounts: accounts(),
};

function collector(): {
  probes: ProbeEvent[];
  report: (probe: ProbeEvent) => void;
} {
  const probes: ProbeEvent[] = [];
  return { probes, report: (probe) => probes.push(probe) };
}

function hasCode(code: number): (error: unknown) => boolean {
  return (error) => (error as { code?: number }).code === code;
}

// --- dispatchRequest (pure) ---

test('dispatchRequest resolves benign reads and the fake account', async () => {
  const { probes, report } = collector();
  assert.equal(
    await dispatchRequest(
      { method: 'eth_chainId' },
      config,
      report,
      'ethereum',
      'evm'
    ),
    '0x1'
  );
  assert.equal(
    await dispatchRequest(
      { method: 'net_version' },
      config,
      report,
      'ethereum',
      'evm'
    ),
    '1'
  );
  assert.deepEqual(
    await dispatchRequest(
      { method: 'eth_accounts' },
      config,
      report,
      'ethereum',
      'evm'
    ),
    ['0xabc']
  );
  assert.deepEqual(
    await dispatchRequest(
      { method: 'eth_requestAccounts' },
      config,
      report,
      'ethereum',
      'evm'
    ),
    ['0xabc']
  );
  assert.equal(probes.length, 4);
  assert.ok(probes.every((p) => p.kind === 'request' && p.namespace === 'evm'));
});

test('dispatchRequest withholds the account when the namespace slot is empty', async () => {
  const { report } = collector();
  const empty: ProviderConfig = {
    chainId: '0x1',
    netVersion: '1',
    accounts: accounts({ bybit: '' }),
  };
  await assert.rejects(
    dispatchRequest(
      { method: 'eth_requestAccounts' },
      empty,
      report,
      'bybitWallet',
      'bybit'
    ),
    hasCode(4001)
  );
});

test('dispatchRequest rejects signing/transaction/unknown methods with 4001', async () => {
  const { report } = collector();
  for (const method of [
    'personal_sign',
    'eth_sendTransaction',
    'wallet_switchEthereumChain',
    'totally_unknown',
  ]) {
    await assert.rejects(
      dispatchRequest({ method }, config, report, 'ethereum', 'evm'),
      hasCode(4001)
    );
  }
});

test('dispatchRequest rejects Object.prototype method names with 4001', async () => {
  const { report } = collector();
  for (const method of [
    'toString',
    'valueOf',
    'hasOwnProperty',
    '__proto__',
    'constructor',
  ]) {
    await assert.rejects(
      dispatchRequest({ method }, config, report, 'ethereum', 'evm'),
      hasCode(4001)
    );
  }
});

test('dispatchRequest reports the method but never the call arguments', async () => {
  const { probes, report } = collector();
  await assert.rejects(
    dispatchRequest(
      { method: 'wallet_switchEthereumChain', params: [{ chainId: '0x89' }] },
      config,
      report,
      'ethereum',
      'evm'
    )
  );
  assert.equal(probes[0].method, 'wallet_switchEthereumChain');
  assert.ok(!JSON.stringify(probes[0]).includes('0x89'));
});

test('dispatchRequest reads the account live from the shared config', async () => {
  const { report } = collector();
  const mutable: ProviderConfig = {
    chainId: '0x1',
    netVersion: '1',
    accounts: accounts({ evm: '0xaaa' }),
  };
  assert.deepEqual(
    await dispatchRequest(
      { method: 'eth_accounts' },
      mutable,
      report,
      'ethereum',
      'evm'
    ),
    ['0xaaa']
  );
  mutable.accounts = accounts({ evm: '0xbbb' });
  assert.deepEqual(
    await dispatchRequest(
      { method: 'eth_accounts' },
      mutable,
      report,
      'ethereum',
      'evm'
    ),
    ['0xbbb']
  );
});

// --- createEvmProvider (proxy) ---

test('provider reports detection flags and answers identity membership', () => {
  const { probes, report } = collector();
  const provider = createEvmProvider(
    report,
    config,
    ['isMetaMask'],
    'ethereum',
    'evm'
  ) as unknown as Record<string, unknown>;

  assert.equal(provider.isMetaMask, true);
  assert.equal(provider.isTrust, false);
  assert.equal(probes.length, 2);
  assert.equal(probes[0].kind, 'detection');
  assert.equal(probes[0].member, 'isMetaMask');
  assert.equal(probes[1].member, 'isTrust');
});

test('the `in` operator detects identity flags but not other names', () => {
  const { report } = collector();
  const provider = createEvmProvider(
    report,
    config,
    ['isMetaMask'],
    'ethereum',
    'evm'
  );
  assert.ok('isMetaMask' in provider);
  assert.equal('isTrust' in provider, false);
  assert.ok('request' in provider);
  assert.ok('isConnected' in provider);
});

test('provider passes real members through and on() returns the provider', async () => {
  const { report } = collector();
  const provider = createEvmProvider(
    report,
    config,
    ['isMetaMask'],
    'ethereum',
    'evm'
  );
  assert.equal(provider.chainId, '0x1');
  assert.equal(provider.isConnected(), true);
  assert.equal(provider.on(), provider);
  assert.equal(provider.removeListener(), provider);
  assert.deepEqual(await provider.request({ method: 'eth_accounts' }), [
    '0xabc',
  ]);
});

test('provider does not expose its internal reporter/config to the page', () => {
  const { report } = collector();
  const provider = createEvmProvider(
    report,
    config,
    ['isMetaMask'],
    'ethereum',
    'evm'
  ) as unknown as Record<string, unknown>;

  const keys = Object.keys(provider);
  assert.equal(keys.includes('reporter'), false);
  assert.equal(keys.includes('config'), false);
  assert.equal(keys.includes('windowKey'), false);
  assert.equal(provider.reporter, undefined);
  assert.equal(provider.config, undefined);

  const serialized = JSON.parse(JSON.stringify(provider)) as Record<
    string,
    unknown
  >;
  assert.equal('reporter' in serialized, false);
  assert.equal('config' in serialized, false);
});
