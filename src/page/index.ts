/**
 * MAIN-world entry point: installs the emulated wallets on the page `window` and
 * announces the EVM identities via EIP-6963. Runs at `document_start` so dApps
 * see a wallet before their own scripts execute. Has NO access to extension APIs;
 * it communicates only through the reporter (window.postMessage).
 */

import { CONFIG } from '../common/config';
import { isProviderConfigEnvelope } from '../common/messaging/messages';
import { createWindowReporter } from './reporter';
import { createEvmProvider } from './EvmProvider';
import type { ProviderConfig } from './EvmProvider';
import { createNamespaceProxy } from './NamespaceProxy';
import { announceEip6963 } from './eip6963';
import { registerSolanaWalletStandard } from './solanaWalletStandard';
import { isLocalHost } from '../common/util/host';

function defineWindowProperty(key: string, value: unknown): void {
  const target = window as unknown as Record<string, unknown>;
  const existing = Object.getOwnPropertyDescriptor(target, key);
  if (existing && !existing.configurable && !existing.writable) {
    // Another provider locked this slot; yield it instead of throwing.
    return;
  }
  try {
    target[key] = value;
  } catch {
    // Slot is otherwise non-writable; leave the existing provider in place.
  }
}

function install(): void {
  const reporter = createWindowReporter();
  const config: ProviderConfig = {
    chainId: CONFIG.provider.chainId,
    netVersion: CONFIG.provider.netVersion,
    accounts: { ...CONFIG.defaults.accounts },
  };

  // The bridge delivers the (possibly user-overridden) accounts shortly after
  // injection; providers share this `config` object, so the update is live. A
  // same-origin page can spoof this envelope, but the accounts are cosmetic fake
  // values (no keys; signing/transactions always reject), so the impact is bounded.
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) {
      return;
    }
    const data: unknown = event.data;
    if (isProviderConfigEnvelope(data)) {
      config.accounts = { ...data.accounts };
    }
  });

  // EIP-6963 first, so a locked legacy slot can never suppress discovery.
  announceEip6963(reporter, config);

  // Legacy window.* slot(s) carry the single primary EVM identity. The key comes
  // from the wallet's own windowKeys (SSOT), not a literal.
  const legacy = CONFIG.emulatedWallets.find(
    (wallet) => wallet.id === CONFIG.legacyEvmWalletId
  );
  if (legacy) {
    for (const key of legacy.windowKeys) {
      defineWindowProperty(
        key,
        createEvmProvider(
          reporter,
          config,
          legacy.detectionFlags,
          key,
          legacy.namespace
        )
      );
    }
  }

  // Non-EVM wallets on their own window keys.
  for (const wallet of CONFIG.emulatedWallets) {
    if (wallet.namespace === 'evm') {
      continue;
    }
    for (const key of wallet.windowKeys) {
      defineWindowProperty(
        key,
        createNamespaceProxy(
          wallet.namespace,
          key,
          reporter,
          config,
          wallet.evmProviderMember
        )
      );
    }
  }

  // Announce the Phantom identity via the Solana Wallet Standard too — modern
  // Solana dApps discover wallets there rather than on `window.solana`.
  registerSolanaWalletStandard(reporter, config);
}

// Local / intranet hosts that excludeMatches cannot express (private IPs,
// single-label names) are out of scope: leave the page untouched.
if (!isLocalHost(window.location.hostname)) {
  install();
}
