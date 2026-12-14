import { CONFIG } from '../common/config';
import type { WalletNamespace } from '../common/config';
import { createEvmProvider } from './EvmProvider';
import type { ProviderConfig } from './EvmProvider';
import {
  accountResolver,
  innerRequestName,
  readValueProp,
} from './namespaceAccounts';
import type { ProbeReporter } from './reporter';

/**
 * Builds a detection-only Proxy for a non-EVM wallet namespace (Keplr, Starknet,
 * Bybit, Bitget, Phantom). Every property access is reported as a detection
 * probe. A concrete value property (e.g. Phantom's `isPhantom`/`publicKey`) is
 * returned directly; any other member is a callable that, when invoked, reports
 * a request probe and then either resolves the configured fake account — in the
 * family's documented shape, via {@link accountResolver} — or rejects. Account
 * methods are honored only when an address is configured for the namespace;
 * everything else (signing, transactions, unknown methods) rejects.
 * `then`/symbol access is passed through so the object is never thenable.
 *
 * `evmProviderMember` (see `EmulatedWallet.evmProviderMember`) names a member
 * that holds a nested EIP-1193 provider instead of a callable — e.g. Bitget's
 * `window.bitkeep.ethereum`. Reading it is still a detection probe; the provider
 * is created once, so repeated reads return the same object.
 */
export function createNamespaceProxy(
  namespace: WalletNamespace,
  windowKey: string,
  reporter: ProbeReporter,
  config: ProviderConfig,
  evmProviderMember?: string
): object {
  const family = CONFIG.addressFamilies[namespace];
  const resolve = accountResolver(family);
  let nestedProvider: object | undefined;

  return new Proxy(
    {},
    {
      get(_target, prop): unknown {
        if (typeof prop === 'symbol' || prop === 'then') {
          return undefined;
        }
        reporter({
          kind: 'detection',
          namespace,
          windowKey,
          member: prop,
          ts: Date.now(),
        });

        if (prop === evmProviderMember) {
          nestedProvider ??= createEvmProvider(
            reporter,
            config,
            [],
            `${windowKey}.${prop}`,
            namespace
          );
          return nestedProvider;
        }

        // Concrete value reads (e.g. `window.solana.isPhantom` / `publicKey`).
        const valueRead = readValueProp(
          family,
          prop,
          config.accounts[namespace]
        );
        if (valueRead) {
          return valueRead.value;
        }

        // Otherwise a callable member: invoking it is a request probe.
        return (...args: unknown[]): Promise<unknown> => {
          const address = config.accounts[namespace];
          reporter({
            kind: 'request',
            namespace,
            windowKey,
            member: prop,
            method: innerRequestName(args) ?? prop,
            ts: Date.now(),
          });
          const result = address ? resolve(prop, args, address) : null;
          return result
            ? Promise.resolve(result.value)
            : Promise.reject(new Error('Wallet method not available.'));
        };
      },
    }
  );
}
