import { test } from 'node:test';
import assert from 'node:assert/strict';

import { announceEip6963 } from '../src/page/eip6963';
import { registerSolanaWalletStandard } from '../src/page/solanaWalletStandard';
import type { ProviderConfig } from '../src/page/EvmProvider';
import type { ProbeEvent } from '../src/common/messaging/messages';
import { classifyProbe } from '../src/common/messaging/classifyProbe';
import { CONFIG } from '../src/common/config';

function makeConfig(): ProviderConfig {
  return {
    chainId: CONFIG.provider.chainId,
    netVersion: CONFIG.provider.netVersion,
    accounts: { ...CONFIG.defaults.accounts },
  };
}

function collector(): {
  probes: ProbeEvent[];
  report: (probe: ProbeEvent) => void;
} {
  const probes: ProbeEvent[] = [];
  return { probes, report: (probe) => probes.push(probe) };
}

interface AnnounceDetail {
  info: { rdns: string; uuid: string };
}

test('EIP-6963: the proactive announcement is not a probe', () => {
  const target = new EventTarget();
  const announced: AnnounceDetail[] = [];
  target.addEventListener('eip6963:announceProvider', (event) => {
    announced.push((event as CustomEvent<AnnounceDetail>).detail);
  });
  const { probes, report } = collector();

  announceEip6963(report, makeConfig(), target);

  assert.deepEqual(
    announced.map((detail) => detail.info.rdns),
    ['io.metamask', 'com.trustwallet.app', 'com.coinbase.wallet']
  );
  assert.deepEqual(probes, []);
});

test('EIP-6963: requestProvider is a presence probe and re-announces', () => {
  const target = new EventTarget();
  const announced: AnnounceDetail[] = [];
  const { probes, report } = collector();
  announceEip6963(report, makeConfig(), target);
  target.addEventListener('eip6963:announceProvider', (event) => {
    announced.push((event as CustomEvent<AnnounceDetail>).detail);
  });

  target.dispatchEvent(new Event('eip6963:requestProvider'));

  assert.equal(probes.length, 1);
  assert.equal(probes[0].namespace, 'evm');
  assert.equal(classifyProbe(probes[0]), 'presence');
  assert.equal(announced.length, 3);
});

test('Wallet Standard: registration through either handshake is a presence probe', () => {
  const target = new EventTarget();
  const registered: object[] = [];
  const api = { register: (wallet: object) => registered.push(wallet) };
  // An app that loaded before us answers our register-wallet event.
  target.addEventListener('wallet-standard:register-wallet', (event) => {
    (event as CustomEvent<(value: unknown) => void>).detail(api);
  });
  const { probes, report } = collector();

  registerSolanaWalletStandard(report, makeConfig(), target);
  // An app that loads later announces itself with app-ready.
  target.dispatchEvent(
    new CustomEvent('wallet-standard:app-ready', { detail: api })
  );

  assert.equal(registered.length, 2);
  assert.equal(probes.length, 2);
  for (const probe of probes) {
    assert.equal(probe.namespace, 'solana');
    assert.equal(classifyProbe(probe), 'presence');
  }
});

test('Wallet Standard: a malformed app-ready payload is ignored', () => {
  const target = new EventTarget();
  const { probes, report } = collector();
  registerSolanaWalletStandard(report, makeConfig(), target);

  for (const detail of [undefined, null, 42, { register: 'nope' }]) {
    target.dispatchEvent(
      new CustomEvent('wallet-standard:app-ready', { detail })
    );
  }
  assert.deepEqual(probes, []);
});
