/**
 * Static configuration — the single source of truth (`CONFIG`).
 *
 * Every configurable aspect of the honeypot — storage layout, defaults, the
 * registry of emulated wallets and their advertised identities, the request-kind
 * taxonomy, and limits — is declared here exactly once. All other modules import
 * from this file instead of hard-coding literals.
 */

/**
 * How the user is alerted when a non-whitelisted site reaches for a wallet.
 * `silent` = nothing (statistics are still recorded); `notice` = an in-page
 * banner is shown once per page load.
 */
export type NotificationLevel = 'silent' | 'notice';

/** UI color theme. `system` follows the OS `prefers-color-scheme`. */
export type Theme = 'system' | 'light' | 'dark';

/** Logical grouping used for emulated wallets and statistics. */
export type WalletNamespace =
  'evm' | 'cosmos' | 'starknet' | 'bybit' | 'bitget' | 'solana';

/**
 * Address-format family of a {@link WalletNamespace}. Drives both the per-format
 * validation of the user-supplied fake address and the shape of the account a
 * provider reports. Several namespaces share a family — Bybit and Bitget inject
 * EIP-1193-style providers, so their addresses are `evm`-formatted.
 */
export type AddressFamily = 'evm' | 'cosmos' | 'starknet' | 'solana';

/**
 * Coarse classification of what a site tried to do, recorded per host.
 *
 * - `presence` — a detection probe (reading an `isX` flag or a non-EVM method
 *   property to check the wallet exists);
 * - `address` — asking for the account(s) (`eth_requestAccounts`, Keplr `enable`…);
 * - `chainId` — reading the active chain/network (`eth_chainId`, `net_version`…);
 * - `signature` — requesting a signature (`personal_sign`, `signAmino`…);
 * - `transaction` — requesting a transaction (`eth_sendTransaction`, `execute`…);
 * - `other` — any other invoked method.
 */
export type RequestKind =
  'presence' | 'address' | 'chainId' | 'signature' | 'transaction' | 'other';

/**
 * EIP-6963 (Multi Injected Provider Discovery) announcement info.
 * Only meaningful for EVM providers, which is where the standard applies.
 */
export interface Eip6963Info {
  /** Reverse-DNS identifier of the impersonated wallet, e.g. `io.metamask`. */
  readonly rdns: string;
  /** Human-readable name announced to dApps. */
  readonly name: string;
  /** Icon as a data URI (placeholder until real assets are provided). */
  readonly icon: string;
}

/** A single wallet identity the honeypot impersonates. */
export interface EmulatedWallet {
  /** Stable internal identifier. */
  readonly id: string;
  /** Namespace used to group probes in statistics. */
  readonly namespace: WalletNamespace;
  /** `window.*` properties the wallet is installed on, e.g. `['ethereum']`. */
  readonly windowKeys: readonly string[];
  /** Boolean detection flags that must resolve truthy, e.g. `isMetaMask`. */
  readonly detectionFlags: readonly string[];
  /** EIP-6963 announcement info (EVM wallets only). */
  readonly eip6963?: Eip6963Info;
  /**
   * Member of a non-EVM wallet object that holds a nested EIP-1193 provider —
   * Bitget injects its EVM provider at `window.bitkeep.ethereum`. That member is
   * served as a detection-only EVM provider (using this namespace's account).
   */
  readonly evmProviderMember?: string;
}

/** Persisted, user-editable configuration. */
export interface HoneypotConfig {
  readonly notificationLevel: NotificationLevel;
  /**
   * Effective trusted hosts (exact host, no scheme/port). The honeypot yields on
   * these — the matching index read by every runtime consumer. It is the union of
   * the seeded defaults and the user's additions.
   */
  readonly whitelist: readonly string[];
  /**
   * The user-added subset of {@link whitelist} (origin marker). Invariant:
   * `customWhitelist ⊆ whitelist`. A host is "default" (seeded, protected from
   * UI removal) when it is in `whitelist` but not here, and "custom" (removable)
   * when it is here.
   */
  readonly customWhitelist: readonly string[];
  /**
   * Fake account each wallet namespace reports, keyed by {@link WalletNamespace}
   * (user-overridable per namespace). An empty string means "not configured":
   * the provider then withholds an address (the honeypot still detects probes).
   * The `evm` slot is seeded with a placeholder; the rest default to empty.
   */
  readonly accounts: Readonly<Record<WalletNamespace, string>>;
  /** UI color theme for the popup and options page. */
  readonly theme: Theme;
}

/** Keys used in `browser.storage.local`. */
export interface LocalStorageKeys {
  readonly config: string;
  /** LRU-ordered list of hosts that have stat records. */
  readonly statsIndex: string;
  /** Prefix for per-host stat record keys (`<prefix><host>`). */
  readonly statsHostPrefix: string;
  /** Global Today/Week/Total event summary (`{ total, daily }`). */
  readonly statsSummary: string;
}

export interface Config {
  readonly storageKeys: {
    readonly local: LocalStorageKeys;
  };
  readonly defaults: HoneypotConfig;
  readonly stats: {
    /** Maximum number of host records kept; oldest are evicted (LRU). */
    readonly maxHosts: number;
    /** Max accepted length of a probe member/method/windowKey. */
    readonly maxMemberLength: number;
    /** Days of daily event buckets kept in the summary (covers Today/Week). */
    readonly retentionDays: number;
  };
  /** Request-type classification (drives the per-host `kinds` breakdown). */
  readonly classification: {
    /** All request kinds, in display order. Drives empty-record construction. */
    readonly kinds: readonly RequestKind[];
    /**
     * Maps an invoked method (EVM RPC method, or a non-EVM API method name) to
     * its kind. A detection probe is always `presence`; an invoked method not in
     * this table is `other`.
     */
    readonly methodKinds: Readonly<Record<string, RequestKind>>;
  };
  /** Toolbar status-dot colors (per-tab badge background). */
  readonly indicator: {
    /** Trusted (whitelisted) host. */
    readonly trusted: string;
    /** Non-trusted host's first probing visit (count === 1). */
    readonly firstProbe: string;
    /** Non-trusted host's repeat probing visits (count > 1). */
    readonly repeatProbe: string;
  };
  /** Tag for probe `window.postMessage` envelopes (MAIN world -> bridge). */
  readonly probeMessageSource: string;
  /** Tag for provider-config `window.postMessage` envelopes (bridge -> MAIN). */
  readonly configMessageSource: string;
  /** Id of the EVM wallet whose flags back the legacy `window.ethereum`. */
  readonly legacyEvmWalletId: string;
  /** Static facts the detection-only EVM provider reports. */
  readonly provider: {
    /** `eth_chainId` response. */
    readonly chainId: string;
    /** `net_version` response. */
    readonly netVersion: string;
  };
  /**
   * Address family per wallet namespace — the single source of truth used to
   * validate a user-supplied fake address and to pick the account response shape.
   */
  readonly addressFamilies: Readonly<Record<WalletNamespace, AddressFamily>>;
  readonly emulatedWallets: readonly EmulatedWallet[];
}

/**
 * Honey-pot icon — a generated SVG (no third-party brand assets) used as the
 * EIP-6963 `info.icon` for every emulated EVM identity. The field must be a data
 * URI (96x96, RFC 2397).
 */
export const HONEYPOT_ICON =
  'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2096%2096%22%20width%3D%2296%22%20height%3D%2296%22%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20rx%3D%2220%22%20fill%3D%22%233a2c1e%22%2F%3E%3Cline%20x1%3D%2248%22%20y1%3D%2213%22%20x2%3D%2248%22%20y2%3D%2237%22%20stroke%3D%22%239c6b34%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%2F%3E%3Cellipse%20cx%3D%2248%22%20cy%3D%2219%22%20rx%3D%227%22%20ry%3D%226%22%20fill%3D%22%239c6b34%22%2F%3E%3Cpath%20d%3D%22M30%2040%20L66%2040%20Q79%2044%2079%2057%20Q79%2075%2048%2075%20Q17%2075%2017%2057%20Q17%2044%2030%2040%20Z%22%20fill%3D%22%23f4a72c%22%2F%3E%3Cpath%20d%3D%22M34%2044%20Q27%2047%2027%2057%20Q27%2066%2033%2071%20Q29%2060%2031%2049%20Q33%2045%2036%2043%20Z%22%20fill%3D%22%23ffc25a%22%20opacity%3D%220.5%22%2F%3E%3Crect%20x%3D%2223%22%20y%3D%2233%22%20width%3D%2250%22%20height%3D%2211%22%20rx%3D%225.5%22%20fill%3D%22%23d8851a%22%2F%3E%3Cpath%20d%3D%22M48%2045%20q5%201%205%208%20q0%206%20-5%206%20q-5%200%20-5%20-6%20q0%20-7%205%20-8%20z%22%20fill%3D%22%23ffd166%22%2F%3E%3C%2Fsvg%3E';

/** Default fake account (a plausible-looking placeholder; user-overridable). */
const DEFAULT_ACCOUNT = '0xb8c1dAb69724da9d3225F14bfD76Ae97bB92BFda';

export const CONFIG: Config = {
  storageKeys: {
    local: {
      config: 'config',
      statsIndex: 'stats_index',
      statsHostPrefix: 'stats:',
      statsSummary: 'stats_summary',
    },
  },
  defaults: {
    notificationLevel: 'silent',
    whitelist: [],
    customWhitelist: [],
    // Per-namespace fake accounts. Only `evm` ships a placeholder; the rest are
    // empty until the user sets them (empty ⇒ the provider withholds an address).
    accounts: {
      evm: DEFAULT_ACCOUNT,
      cosmos: '',
      starknet: '',
      bybit: '',
      bitget: '',
      solana: '',
    },
    theme: 'system',
  },
  stats: {
    maxHosts: 2000,
    maxMemberLength: 128,
    retentionDays: 8,
  },
  classification: {
    kinds: [
      'presence',
      'address',
      'chainId',
      'signature',
      'transaction',
      'other',
    ],
    // Public, standardized wallet API method names. Anything not listed folds
    // into `other`. Wrapped calls (`request({ method })` / Starknet
    // `request({ type })`) are classified by their inner name. EVM RPC methods
    // and non-EVM (Keplr/Starknet/Solana/Bybit/Bitget) method names share one
    // table — the names do not collide.
    methodKinds: {
      // EVM — account access
      eth_accounts: 'address',
      eth_requestAccounts: 'address',
      wallet_requestPermissions: 'address',
      // EVM — chain / network read
      eth_chainId: 'chainId',
      net_version: 'chainId',
      // EVM — signatures
      personal_sign: 'signature',
      eth_sign: 'signature',
      eth_signTypedData: 'signature',
      eth_signTypedData_v1: 'signature',
      eth_signTypedData_v3: 'signature',
      eth_signTypedData_v4: 'signature',
      // EVM — transactions (incl. EIP-5792 batched calls)
      eth_sendTransaction: 'transaction',
      eth_signTransaction: 'transaction',
      eth_sendRawTransaction: 'transaction',
      wallet_sendCalls: 'transaction',
      // Non-EVM — account access (Keplr, Starknet, Bybit, Bitget, Phantom)
      enable: 'address',
      connect: 'address',
      getKey: 'address',
      getKeys: 'address',
      getAccounts: 'address',
      requestAccounts: 'address',
      wallet_requestAccounts: 'address',
      starknet_requestAccounts: 'address',
      // Starknet wallet API (`request({ type })`)
      wallet_requestChainId: 'chainId',
      wallet_signTypedData: 'signature',
      wallet_addInvokeTransaction: 'transaction',
      wallet_addDeclareTransaction: 'transaction',
      getOfflineSigner: 'address',
      getOfflineSignerAuto: 'address',
      getOfflineSignerOnlyAmino: 'address',
      // Non-EVM — chain read
      getChainId: 'chainId',
      getChainInfosWithoutEndpoints: 'chainId',
      // Non-EVM — signatures
      sign: 'signature',
      signAmino: 'signature',
      signDirect: 'signature',
      signArbitrary: 'signature',
      signMessage: 'signature',
      signIn: 'signature',
      // Non-EVM — transactions
      sendTx: 'transaction',
      sendTransaction: 'transaction',
      execute: 'transaction',
      addInvokeTransaction: 'transaction',
      signTransaction: 'transaction',
      signAllTransactions: 'transaction',
      signAndSendTransaction: 'transaction',
      signAndSendAllTransactions: 'transaction',
    },
  },
  indicator: {
    trusted: '#2e7d32',
    firstProbe: '#c62828',
    repeatProbe: '#ef6c00',
  },
  probeMessageSource: 'web3-honeypot/probe',
  configMessageSource: 'web3-honeypot/config',
  legacyEvmWalletId: 'metamask',
  provider: {
    chainId: '0x1',
    netVersion: '1',
  },
  addressFamilies: {
    evm: 'evm',
    cosmos: 'cosmos',
    starknet: 'starknet',
    // Bybit and Bitget inject EIP-1193-style providers; their accounts are
    // EVM-formatted addresses.
    bybit: 'evm',
    bitget: 'evm',
    solana: 'solana',
  },
  emulatedWallets: [
    {
      id: 'metamask',
      namespace: 'evm',
      windowKeys: ['ethereum'],
      detectionFlags: ['isMetaMask'],
      eip6963: {
        rdns: 'io.metamask',
        name: 'MetaMask',
        icon: HONEYPOT_ICON,
      },
    },
    {
      id: 'trust',
      namespace: 'evm',
      windowKeys: ['ethereum'],
      detectionFlags: ['isTrust', 'isTrustWallet'],
      eip6963: {
        rdns: 'com.trustwallet.app',
        name: 'Trust Wallet',
        icon: HONEYPOT_ICON,
      },
    },
    {
      id: 'coinbase',
      namespace: 'evm',
      windowKeys: ['ethereum'],
      detectionFlags: ['isCoinbaseWallet'],
      eip6963: {
        rdns: 'com.coinbase.wallet',
        name: 'Coinbase Wallet',
        icon: HONEYPOT_ICON,
      },
    },
    {
      id: 'keplr',
      namespace: 'cosmos',
      windowKeys: ['keplr'],
      detectionFlags: [],
    },
    {
      id: 'argentx',
      namespace: 'starknet',
      windowKeys: ['starknet_argentX'],
      detectionFlags: [],
    },
    {
      id: 'braavos',
      namespace: 'starknet',
      windowKeys: ['starknet_braavos'],
      detectionFlags: [],
    },
    {
      id: 'bybit',
      namespace: 'bybit',
      windowKeys: ['bybitWallet'],
      detectionFlags: [],
    },
    {
      id: 'bitget',
      namespace: 'bitget',
      windowKeys: ['bitkeep'],
      detectionFlags: [],
      evmProviderMember: 'ethereum',
    },
    {
      id: 'phantom',
      namespace: 'solana',
      windowKeys: ['solana'],
      detectionFlags: [],
    },
  ],
};
