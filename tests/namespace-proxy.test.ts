import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createNamespaceProxy } from '../src/page/NamespaceProxy';
import type { ProviderConfig } from '../src/page/EvmProvider';
import type { ProbeEvent } from '../src/common/messaging/messages';

const EVM_ADDR = '0xb8c1dAb69724da9d3225F14bfD76Ae97bB92BFda';

function makeConfig(
  overrides: Partial<ProviderConfig['accounts']> = {}
): ProviderConfig {
  return {
    chainId: '0x1',
    netVersion: '1',
    accounts: {
      evm: '',
      cosmos: '',
      starknet: '',
      bybit: '',
      bitget: '',
      solana: '',
      ...overrides,
    },
  };
}

function collector(): {
  probes: ProbeEvent[];
  report: (probe: ProbeEvent) => void;
} {
  const probes: ProbeEvent[] = [];
  return { probes, report: (probe) => probes.push(probe) };
}

// --- generic detection behavior ---

test('property access reports a detection probe; then/symbol pass through', () => {
  const { probes, report } = collector();
  const keplr = createNamespaceProxy(
    'cosmos',
    'keplr',
    report,
    makeConfig()
  ) as Record<string, unknown>;

  assert.equal(typeof keplr.enable, 'function');
  assert.equal(probes.length, 1);
  assert.equal(probes[0].kind, 'detection');
  assert.equal(probes[0].namespace, 'cosmos');
  assert.equal(probes[0].member, 'enable');

  // `then` is not trapped, so the proxy is never mistaken for a thenable.
  assert.equal(keplr.then, undefined);
  assert.equal(probes.length, 1);
});

test('invoking a member reports a request probe', async () => {
  const { probes, report } = collector();
  const keplr = createNamespaceProxy(
    'cosmos',
    'keplr',
    report,
    makeConfig({ cosmos: 'cosmos1abc' })
  ) as Record<string, () => Promise<unknown>>;

  await keplr.enable();
  assert.equal(probes[1].kind, 'request');
  assert.equal(probes[1].method, 'enable');
});

// --- cosmos (Keplr) ---

test('cosmos returns the bech32 address via getKey when configured', async () => {
  const { report } = collector();
  const keplr = createNamespaceProxy(
    'cosmos',
    'keplr',
    report,
    makeConfig({ cosmos: 'cosmos1abc' })
  ) as Record<string, (arg?: unknown) => Promise<unknown>>;

  assert.equal(await keplr.enable('cosmoshub-4'), undefined);
  const key = (await keplr.getKey('cosmoshub-4')) as { bech32Address: string };
  assert.equal(key.bech32Address, 'cosmos1abc');
  // Signing still rejects.
  await assert.rejects(keplr.signAmino());
});

test('cosmos withholds the account when unconfigured', async () => {
  const { report } = collector();
  const keplr = createNamespaceProxy(
    'cosmos',
    'keplr',
    report,
    makeConfig()
  ) as Record<string, (arg?: unknown) => Promise<unknown>>;

  await assert.rejects(keplr.getKey('cosmoshub-4'));
  await assert.rejects(keplr.enable('cosmoshub-4'));
});

// --- starknet ---

test('starknet returns the felt address via enable and request', async () => {
  const { probes, report } = collector();
  const sn = createNamespaceProxy(
    'starknet',
    'starknet_argentX',
    report,
    makeConfig({ starknet: '0x4' })
  ) as Record<string, (arg?: unknown) => Promise<unknown>>;

  assert.deepEqual(await sn.enable(), ['0x4']);
  assert.deepEqual(await sn.request({ type: 'wallet_requestAccounts' }), [
    '0x4',
  ]);
  // The wrapped request is reported with its inner type for classification.
  assert.equal(probes[probes.length - 1].method, 'wallet_requestAccounts');
  await assert.rejects(sn.request({ type: 'wallet_signTypedData' }));
});

// --- bybit / bitget (EVM family) ---

test('bybit (EVM family) returns the address via enable and request', async () => {
  const { probes, report } = collector();
  const bybit = createNamespaceProxy(
    'bybit',
    'bybitWallet',
    report,
    makeConfig({ bybit: EVM_ADDR })
  ) as Record<string, (arg?: unknown) => Promise<unknown>>;

  assert.deepEqual(await bybit.enable(), [EVM_ADDR]);
  assert.deepEqual(await bybit.request({ method: 'eth_requestAccounts' }), [
    EVM_ADDR,
  ]);
  assert.equal(probes[probes.length - 1].method, 'eth_requestAccounts');
  await assert.rejects(bybit.request({ method: 'personal_sign' }));
});

// --- solana (Phantom) ---

test('solana exposes isPhantom and the public key when configured', async () => {
  const { report } = collector();
  const sol = createNamespaceProxy(
    'solana',
    'solana',
    report,
    makeConfig({ solana: 'So11111111111111111111111111111111111111112' })
  ) as Record<string, unknown>;

  assert.equal(sol.isPhantom, true);
  assert.equal(sol.isConnected, true);
  assert.equal(
    (sol.publicKey as { toString(): string }).toString(),
    'So11111111111111111111111111111111111111112'
  );

  const connect = sol.connect as () => Promise<{
    publicKey: { toString(): string };
  }>;
  const resp = await connect();
  assert.equal(
    resp.publicKey.toString(),
    'So11111111111111111111111111111111111111112'
  );
});

test('solana public key is identity-stable across reads and connect', async () => {
  const { report } = collector();
  const sol = createNamespaceProxy(
    'solana',
    'solana',
    report,
    makeConfig({ solana: 'So11111111111111111111111111111111111111112' })
  ) as Record<string, unknown>;

  const fromProp = sol.publicKey as { equals(o: unknown): boolean };
  const connect = sol.connect as () => Promise<{ publicKey: unknown }>;
  const fromConnect = (await connect()).publicKey;
  // dApps compare the key from connect() with window.solana.publicKey.
  assert.equal(fromProp, fromConnect);
  assert.equal(fromProp.equals(fromConnect), true);
});

test('solana withholds the public key and connect when unconfigured', async () => {
  const { report } = collector();
  const sol = createNamespaceProxy(
    'solana',
    'solana',
    report,
    makeConfig()
  ) as Record<string, unknown>;

  assert.equal(sol.isPhantom, true);
  assert.equal(sol.isConnected, false);
  assert.equal(sol.publicKey, null);
  await assert.rejects((sol.connect as () => Promise<unknown>)());
});

// --- nested EVM provider (Bitget: window.bitkeep.ethereum) ---

interface NestedEvm {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

test('bitget serves its documented nested EVM provider at .ethereum', async () => {
  const { probes, report } = collector();
  const proxy = createNamespaceProxy(
    'bitget',
    'bitkeep',
    report,
    makeConfig({ bitget: EVM_ADDR }),
    'ethereum'
  ) as { ethereum: NestedEvm };

  const provider = proxy.ethereum;
  assert.equal(proxy.ethereum, provider); // one provider per page
  assert.deepEqual(await provider.request({ method: 'eth_requestAccounts' }), [
    EVM_ADDR,
  ]);
  await assert.rejects(
    provider.request({ method: 'personal_sign', params: ['0x00', EVM_ADDR] }),
    (error: { code?: number }) => error.code === 4001
  );

  // Reading `.ethereum` is a detection probe; the calls are request probes.
  assert.deepEqual(
    probes.map((p) => [p.kind, p.method ?? p.member]),
    [
      ['detection', 'ethereum'],
      ['detection', 'ethereum'],
      ['request', 'eth_requestAccounts'],
      ['request', 'personal_sign'],
    ]
  );
});

test('the nested provider withholds the account when bitget has none', async () => {
  const { report } = collector();
  const proxy = createNamespaceProxy(
    'bitget',
    'bitkeep',
    report,
    makeConfig({ evm: EVM_ADDR }),
    'ethereum'
  ) as { ethereum: NestedEvm };
  await assert.rejects(proxy.ethereum.request({ method: 'eth_accounts' }));
});
