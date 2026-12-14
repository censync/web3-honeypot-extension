import type { WalletNamespace } from '../common/config';
import type { ProbeReporter } from './reporter';

export interface RequestArguments {
  readonly method: string;
  readonly params?: readonly unknown[] | object;
}

export interface ProviderRpcError extends Error {
  code: number;
  data?: unknown;
}

export interface ProviderConfig {
  readonly chainId: string;
  readonly netVersion: string;
  /**
   * Per-namespace fake accounts. Mutable: the config channel replaces it live
   * when the bridge delivers the user's override. An empty entry means the
   * namespace has no configured account, so account methods are withheld.
   */
  accounts: Record<WalletNamespace, string>;
}

/** Public EIP-1193-ish surface the emulated provider exposes to the page. */
export interface EmulatedProvider {
  request(args: RequestArguments): Promise<unknown>;
  enable(): Promise<unknown>;
  on(): EmulatedProvider;
  removeListener(): EmulatedProvider;
  isConnected(): boolean;
  readonly chainId: string;
  readonly networkVersion: string;
  readonly selectedAddress: string;
}

/** EIP-1193 "user rejected the request". */
const REJECT_CODE = 4001;
const REJECT_MESSAGE =
  'The requested method has not been authorized by the user.';

/** Methods that resolve with the single fake account. */
const ACCOUNT_METHODS: ReadonlySet<string> = new Set([
  'eth_accounts',
  'eth_requestAccounts',
]);

/**
 * Benign read responses, keyed by method. A Map (not an object) is used so a
 * page-controlled method name cannot reach `Object.prototype` members; every
 * method outside this map and {@link ACCOUNT_METHODS} is rejected.
 */
const READ_RESPONSES: ReadonlyMap<string, (config: ProviderConfig) => unknown> =
  new Map([
    ['eth_chainId', (config: ProviderConfig) => config.chainId],
    ['net_version', (config: ProviderConfig) => config.netVersion],
  ]);

function providerRpcError(code: number, message: string): ProviderRpcError {
  const error = new Error(message) as ProviderRpcError;
  error.code = code;
  return error;
}

/**
 * Pure, detection-only EIP-1193 `request` dispatch. Reports every call as a
 * probe, then resolves a small benign set (and the fake account) while rejecting
 * everything that would need a real key with code 4001. Stateless: the config is
 * read live, so a user override of the fake account applies immediately.
 */
export function dispatchRequest(
  args: RequestArguments,
  config: ProviderConfig,
  reporter: ProbeReporter,
  windowKey: string,
  accountKey: WalletNamespace
): Promise<unknown> {
  const method = args.method;
  reporter({
    kind: 'request',
    namespace: 'evm',
    windowKey,
    member: method,
    method,
    ts: Date.now(),
  });

  if (ACCOUNT_METHODS.has(method)) {
    const account = config.accounts[accountKey];
    // No configured account ⇒ withhold (reject), never report an empty address.
    return account
      ? Promise.resolve([account])
      : Promise.reject(providerRpcError(REJECT_CODE, REJECT_MESSAGE));
  }
  const read = READ_RESPONSES.get(method);
  if (read) {
    return Promise.resolve(read(config));
  }
  return Promise.reject(providerRpcError(REJECT_CODE, REJECT_MESSAGE));
}

/**
 * Builds an emulated EVM provider. The reporter/config/windowKey are captured in
 * a closure — NOT stored as enumerable own properties — so a page cannot read the
 * honeypot's reporting closure or internals off `window.ethereum` (e.g. via
 * `Object.keys`/`JSON.stringify`). The `get` trap logs a detection probe for each
 * `isX` flag read and returns whether the flag belongs to this identity. The
 * `has` trap answers the `in` operator with that same membership but does NOT log
 * — a membership check is not an access, and logging it would double-count the
 * common read-then-check pattern. Real members and `then`/symbol access pass
 * through unchanged.
 */
export function createEvmProvider(
  reporter: ProbeReporter,
  config: ProviderConfig,
  detectionFlags: readonly string[],
  windowKey: string,
  accountKey: WalletNamespace
): EmulatedProvider {
  const flags = new Set(detectionFlags);

  const provider: EmulatedProvider = {
    get chainId() {
      return config.chainId;
    },
    get networkVersion() {
      return config.netVersion;
    },
    get selectedAddress() {
      return config.accounts[accountKey];
    },
    isConnected() {
      return true;
    },
    request(args) {
      return dispatchRequest(args, config, reporter, windowKey, accountKey);
    },
    enable() {
      return dispatchRequest(
        { method: 'eth_requestAccounts' },
        config,
        reporter,
        windowKey,
        accountKey
      );
    },
    on() {
      return proxy;
    },
    removeListener() {
      return proxy;
    },
  };

  const proxy: EmulatedProvider = new Proxy(provider, {
    get(target, prop, receiver): unknown {
      if (typeof prop === 'symbol' || prop === 'then' || prop in target) {
        return Reflect.get(target, prop, receiver);
      }
      if (prop.startsWith('is')) {
        reporter({
          kind: 'detection',
          namespace: 'evm',
          windowKey,
          member: prop,
          ts: Date.now(),
        });
        return flags.has(prop);
      }
      return undefined;
    },
    has(target, prop): boolean {
      // Membership only — intentionally no probe (see the doc comment above).
      if (prop in target) {
        return true;
      }
      return (
        typeof prop === 'string' && prop.startsWith('is') && flags.has(prop)
      );
    },
  });

  return proxy;
}
