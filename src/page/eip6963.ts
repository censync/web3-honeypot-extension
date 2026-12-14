import { CONFIG } from '../common/config';
import type { EmulatedWallet } from '../common/config';
import { uuidv4 } from '../common/util/uuid';
import { createEvmProvider } from './EvmProvider';
import type { ProviderConfig } from './EvmProvider';
import type { ProbeReporter } from './reporter';

interface Eip6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

interface Eip6963ProviderDetail {
  info: Eip6963ProviderInfo;
  provider: unknown;
}

function buildDetail(
  wallet: EmulatedWallet,
  reporter: ProbeReporter,
  config: ProviderConfig
): Eip6963ProviderDetail | null {
  if (!wallet.eip6963) {
    return null;
  }
  return {
    info: Object.freeze({
      uuid: uuidv4(),
      name: wallet.eip6963.name,
      icon: wallet.eip6963.icon,
      rdns: wallet.eip6963.rdns,
    }),
    provider: createEvmProvider(
      reporter,
      config,
      wallet.detectionFlags,
      wallet.eip6963.rdns,
      wallet.namespace
    ),
  };
}

/** EIP-6963 events (the dApp requests, wallets announce). */
const REQUEST_PROVIDER_EVENT = 'eip6963:requestProvider';
const ANNOUNCE_PROVIDER_EVENT = 'eip6963:announceProvider';

/**
 * Announces every EVM identity via EIP-6963 (Multi Injected Provider Discovery),
 * both proactively and in response to `eip6963:requestProvider`. Each identity
 * keeps a stable uuid for the page's lifetime.
 *
 * A `requestProvider` event is the page asking which wallets are installed, so
 * it is reported as a `presence` probe: wallet libraries (wagmi, RainbowKit,
 * Web3Modal…) discover wallets this way on load, without touching a provider
 * until the user clicks Connect. Our own proactive announcement is not a probe.
 */
export function announceEip6963(
  reporter: ProbeReporter,
  config: ProviderConfig,
  target: EventTarget = window
): void {
  const details: Eip6963ProviderDetail[] = [];
  for (const wallet of CONFIG.emulatedWallets) {
    const detail = buildDetail(wallet, reporter, config);
    if (detail) {
      details.push(detail);
    }
  }

  const announce = (): void => {
    for (const detail of details) {
      target.dispatchEvent(
        new CustomEvent(ANNOUNCE_PROVIDER_EVENT, {
          detail: Object.freeze(detail),
        })
      );
    }
  };

  target.addEventListener(REQUEST_PROVIDER_EVENT, () => {
    reporter({
      kind: 'detection',
      namespace: 'evm',
      windowKey: 'eip6963',
      member: REQUEST_PROVIDER_EVENT,
      ts: Date.now(),
    });
    announce();
  });
  announce();
}
