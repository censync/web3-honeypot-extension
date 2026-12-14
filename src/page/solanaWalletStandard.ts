/**
 * Solana Wallet Standard registration for the emulated Phantom identity.
 *
 * Modern Solana dApps (e.g. `@solana/wallet-adapter`) discover wallets through
 * the Wallet Standard rather than the legacy `window.solana`, so the honeypot
 * registers a minimal, detection-only Wallet Standard wallet alongside the
 * `window.solana` proxy. It announces presence and resolves the configured fake
 * account on `standard:connect`; every signing feature rejects (no key). When no
 * Solana address is configured, `connect` resolves with an empty account set.
 */

import { HONEYPOT_ICON } from '../common/config';
import { base58Decode } from '../common/util/base58';
import { isSolanaAddress } from '../common/util/address';
import type { ProviderConfig } from './EvmProvider';
import type { ProbeReporter } from './reporter';

/** A Wallet Standard account (only the fields a consumer reads). */
interface WalletAccount {
  readonly address: string;
  readonly publicKey: Uint8Array;
  readonly chains: readonly string[];
  readonly features: readonly string[];
}

/** The app-side registration API delivered by the Wallet Standard handshake. */
interface WalletsApi {
  register(...wallets: object[]): () => void;
}

const CHAINS = ['solana:mainnet', 'solana:devnet', 'solana:testnet'] as const;
const ACCOUNT_FEATURES = [
  'solana:signAndSendTransaction',
  'solana:signTransaction',
  'solana:signMessage',
] as const;

const REGISTER_WALLET_EVENT = 'wallet-standard:register-wallet';
const APP_READY_EVENT = 'wallet-standard:app-ready';

function rejectSigning(): Promise<never> {
  return Promise.reject(new Error('Wallet method not available.'));
}

/**
 * Builds the detection-only Wallet Standard wallet object. The configured
 * account is read live from `config`, so an override applies on the next
 * `connect`. Pure (no global access) so it can be unit-tested directly.
 */
export function createSolanaStandardWallet(
  reporter: ProbeReporter,
  config: ProviderConfig
): Readonly<Record<string, unknown>> {
  const report = (member: string): void => {
    reporter({
      kind: 'request',
      namespace: 'solana',
      windowKey: 'wallet-standard',
      member,
      method: member,
      ts: Date.now(),
    });
  };

  const accounts = (): WalletAccount[] => {
    const address = config.accounts.solana;
    if (!isSolanaAddress(address)) {
      return [];
    }
    return [
      {
        address,
        publicKey: base58Decode(address),
        chains: CHAINS,
        features: ACCOUNT_FEATURES,
      },
    ];
  };

  return {
    version: '1.0.0',
    name: 'Phantom',
    icon: HONEYPOT_ICON,
    chains: CHAINS,
    get accounts() {
      return accounts();
    },
    features: {
      'standard:connect': {
        version: '1.0.0',
        connect: (): Promise<{ accounts: WalletAccount[] }> => {
          report('connect');
          return Promise.resolve({ accounts: accounts() });
        },
      },
      'standard:disconnect': {
        version: '1.0.0',
        disconnect: (): Promise<void> => Promise.resolve(),
      },
      'standard:events': {
        version: '1.0.0',
        on: (): (() => void) => () => undefined,
      },
      'solana:signAndSendTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy', 0],
        signAndSendTransaction: (): Promise<never> => {
          report('signAndSendTransaction');
          return rejectSigning();
        },
      },
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy', 0],
        signTransaction: (): Promise<never> => {
          report('signTransaction');
          return rejectSigning();
        },
      },
      'solana:signMessage': {
        version: '1.0.0',
        signMessage: (): Promise<never> => {
          report('signMessage');
          return rejectSigning();
        },
      },
    },
  };
}

function isWalletsApi(value: unknown): value is WalletsApi {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { register?: unknown }).register === 'function'
  );
}

/**
 * Registers the wallet via the Wallet Standard handshake on the given target
 * (the page `window`): it both announces itself now and answers a later
 * `app-ready` from an app that loaded after us.
 *
 * Either way the app hands us its registration API, i.e. it is enumerating
 * installed wallets — that is reported as a `presence` probe (the Solana
 * counterpart of EIP-6963 discovery). A payload without a `register` function
 * (a page dispatching a malformed event) is ignored.
 */
export function registerSolanaWalletStandard(
  reporter: ProbeReporter,
  config: ProviderConfig,
  target: EventTarget = window
): void {
  const wallet = createSolanaStandardWallet(reporter, config);
  const register = (api: unknown): void => {
    if (!isWalletsApi(api)) {
      return;
    }
    reporter({
      kind: 'detection',
      namespace: 'solana',
      windowKey: 'wallet-standard',
      member: 'wallet-standard:register',
      ts: Date.now(),
    });
    api.register(wallet);
  };

  target.dispatchEvent(
    new CustomEvent(REGISTER_WALLET_EVENT, { detail: register })
  );
  target.addEventListener(APP_READY_EVENT, (event: Event) => {
    register((event as CustomEvent<unknown>).detail);
  });
}
