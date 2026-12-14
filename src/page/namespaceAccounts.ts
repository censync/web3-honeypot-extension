/**
 * Per-{@link AddressFamily} account responses for the non-EVM namespace proxies.
 *
 * Detection-only depth: each family resolves the configured fake address through
 * the wallet's documented account-discovery entry points, in the documented
 * shape — and nothing else. There is no key material; signing and transaction
 * methods are not handled here, so the proxy rejects them. An empty configured
 * address is handled by the caller (the account is withheld, i.e. rejected).
 */

import type { AddressFamily } from '../common/config';

/** No key material — the honeypot exposes a display address only. */
const NO_BYTES = new Uint8Array(0);

/**
 * A Phantom-style `PublicKey` that carries only the configured base58 address.
 * Memoized per address so the key exposed as `window.solana.publicKey` and the
 * one returned by `connect()` are the same instance — dApps compare them by
 * identity and via `equals()`.
 */
const PUBLIC_KEYS = new Map<string, object>();
function solanaPublicKey(address: string): object {
  let pk = PUBLIC_KEYS.get(address);
  if (!pk) {
    pk = {
      toString: () => address,
      toBase58: () => address,
      equals: (other: { toString(): string }) => other.toString() === address,
    };
    PUBLIC_KEYS.set(address, pk);
  }
  return pk;
}

/**
 * A Keplr `Key` with the fields dApps actually read. `bech32Address` is the
 * configured fake address; the raw `pubKey`/`address` byte arrays are empty
 * because the honeypot holds no key.
 */
function keplrKey(address: string): object {
  return {
    name: 'Account 1',
    algo: 'secp256k1',
    bech32Address: address,
    address: NO_BYTES,
    pubKey: NO_BYTES,
    isNanoLedger: false,
    isKeystone: false,
  };
}

/**
 * The inner method/type of a wrapped request — `{ method }` for EVM/Solana
 * `request`, `{ type }` for Starknet `request`. Returned so the proxy can both
 * classify the probe accurately and decide whether it is an account request.
 */
export function innerRequestName(args: readonly unknown[]): string | undefined {
  const first = args[0];
  if (first !== null && typeof first === 'object') {
    const method = (first as { method?: unknown }).method;
    if (typeof method === 'string') {
      return method;
    }
    const type = (first as { type?: unknown }).type;
    if (typeof type === 'string') {
      return type;
    }
  }
  return undefined;
}

/** Resolves an account request to its shaped value, or `null` to reject. */
export type AccountResolver = (
  member: string,
  args: readonly unknown[],
  address: string
) => { readonly value: unknown } | null;

const EVM_ACCOUNT_METHODS: ReadonlySet<string> = new Set([
  'eth_accounts',
  'eth_requestAccounts',
]);

const STARKNET_ACCOUNT_TYPES: ReadonlySet<string> = new Set([
  'wallet_requestAccounts',
  'starknet_requestAccounts',
]);

const RESOLVERS: Readonly<Record<AddressFamily, AccountResolver>> = {
  // Bybit/Bitget inject EIP-1193 providers: `enable()` or `request(eth_*Accounts)`.
  evm(member, args, address) {
    if (member === 'enable') {
      return { value: [address] };
    }
    if (
      member === 'request' &&
      EVM_ACCOUNT_METHODS.has(innerRequestName(args) ?? '')
    ) {
      return { value: [address] };
    }
    return null;
  },
  // Keplr: `enable(chainId)` unlocks (resolves void); `getKey(chainId)` returns
  // the Key whose `bech32Address` the dApp reads.
  cosmos(member, _args, address) {
    if (member === 'enable') {
      return { value: undefined };
    }
    if (member === 'getKey') {
      return { value: keplrKey(address) };
    }
    return null;
  },
  // Starknet: legacy `enable()` and modern `request({ type })` both yield the
  // account address array.
  starknet(member, args, address) {
    if (member === 'enable') {
      return { value: [address] };
    }
    if (
      member === 'request' &&
      STARKNET_ACCOUNT_TYPES.has(innerRequestName(args) ?? '')
    ) {
      return { value: [address] };
    }
    return null;
  },
  // Phantom: `connect()` (or `request({ method: 'connect' })`) resolves the
  // public key.
  solana(member, args, address) {
    if (member === 'connect') {
      return { value: { publicKey: solanaPublicKey(address) } };
    }
    if (member === 'request' && innerRequestName(args) === 'connect') {
      return { value: { publicKey: solanaPublicKey(address) } };
    }
    return null;
  },
};

export function accountResolver(family: AddressFamily): AccountResolver {
  return RESOLVERS[family];
}

/**
 * Reads a concrete (non-function) wallet property by name. Returns `null` when
 * the family has no such value property (the proxy then serves a callable
 * member); returning `{ value: null }` is distinct — it is a real `null` read
 * (e.g. `window.solana.publicKey` before an address is configured).
 *
 * Phantom advertises itself with `isPhantom` and exposes the live `publicKey`.
 */
export function readValueProp(
  family: AddressFamily,
  member: string,
  address: string
): { readonly value: unknown } | null {
  if (family === 'solana') {
    switch (member) {
      case 'isPhantom':
        return { value: true };
      case 'isConnected':
        return { value: address !== '' };
      case 'publicKey':
        return { value: address ? solanaPublicKey(address) : null };
      default:
        return null;
    }
  }
  return null;
}
