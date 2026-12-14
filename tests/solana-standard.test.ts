import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSolanaStandardWallet } from '../src/page/solanaWalletStandard';
import type { ProviderConfig } from '../src/page/EvmProvider';
import type { ProbeEvent } from '../src/common/messaging/messages';

const SOL = 'So11111111111111111111111111111111111111112';

function makeConfig(solana = ''): ProviderConfig {
  return {
    chainId: '0x1',
    netVersion: '1',
    accounts: {
      evm: '',
      cosmos: '',
      starknet: '',
      bybit: '',
      bitget: '',
      solana,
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

interface ConnectResult {
  accounts: { address: string; publicKey: Uint8Array }[];
}

function feature(
  wallet: Readonly<Record<string, unknown>>,
  name: string,
  method: string
): () => Promise<unknown> {
  const features = wallet.features as Record<
    string,
    Record<string, () => Promise<unknown>>
  >;
  return features[name][method];
}

test('the Wallet Standard wallet announces the Phantom identity', () => {
  const { report } = collector();
  const wallet = createSolanaStandardWallet(report, makeConfig(SOL));
  assert.equal(wallet.name, 'Phantom');
  assert.equal(wallet.version, '1.0.0');
  assert.ok((wallet.chains as string[]).includes('solana:mainnet'));
  const features = wallet.features as Record<string, unknown>;
  assert.ok('standard:connect' in features);
  assert.ok('solana:signMessage' in features);
});

test('standard:connect resolves the configured account with a 32-byte key', async () => {
  const { probes, report } = collector();
  const wallet = createSolanaStandardWallet(report, makeConfig(SOL));

  const connect = feature(wallet, 'standard:connect', 'connect');
  const result = (await connect()) as ConnectResult;
  assert.equal(result.accounts.length, 1);
  assert.equal(result.accounts[0].address, SOL);
  assert.equal(result.accounts[0].publicKey.length, 32);

  // The live `accounts` getter reflects the same account.
  assert.equal((wallet.accounts as unknown[]).length, 1);
  assert.equal(probes[probes.length - 1].method, 'connect');
});

test('signing features reject and are logged', async () => {
  const { probes, report } = collector();
  const wallet = createSolanaStandardWallet(report, makeConfig(SOL));

  await assert.rejects(feature(wallet, 'solana:signMessage', 'signMessage')());
  await assert.rejects(
    feature(wallet, 'solana:signTransaction', 'signTransaction')()
  );
  assert.ok(probes.some((p) => p.method === 'signMessage'));
});

test('connect yields no accounts when no Solana address is configured', async () => {
  const { report } = collector();
  const wallet = createSolanaStandardWallet(report, makeConfig());

  const connect = feature(wallet, 'standard:connect', 'connect');
  const result = (await connect()) as ConnectResult;
  assert.deepEqual(result.accounts, []);
  assert.deepEqual(wallet.accounts, []);
});
