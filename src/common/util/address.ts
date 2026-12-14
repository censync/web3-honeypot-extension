/**
 * Validation of the user-supplied fake accounts, one validator per address
 * {@link AddressFamily}. Matching is format-level (shape, charset, length) — no
 * cryptographic checksum — which is enough to reject an address pasted into the
 * wrong family's field while keeping the code dependency-free.
 */

import type { AddressFamily } from '../config';

/** EVM (and EVM-injected Bybit/Bitget): `0x` + 40 hex. */
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Starknet contract address: a field element ≤ 252 bits ⇒ `0x` + 1–64 hex. */
const STARKNET_ADDRESS = /^0x[0-9a-fA-F]{1,64}$/;

/** Base58 (no `0`, `O`, `I`, `l`); a 32-byte key encodes to 32–44 chars. */
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Bech32 shape (format only): a lowercase human-readable prefix, the `1`
 * separator, then the bech32 data alphabet — which omits `1`, `b`, `i`, `o`.
 * The 6-char checksum is part of the data run; we do not verify the polymod.
 */
const COSMOS_ADDRESS = /^[a-z]{1,83}1[ac-hj-np-z02-9]{6,}$/;

export function isEvmAddress(value: string): boolean {
  return EVM_ADDRESS.test(value);
}

export function isStarknetAddress(value: string): boolean {
  return STARKNET_ADDRESS.test(value);
}

export function isSolanaAddress(value: string): boolean {
  return SOLANA_ADDRESS.test(value);
}

export function isCosmosAddress(value: string): boolean {
  return COSMOS_ADDRESS.test(value);
}

const VALIDATORS: Readonly<Record<AddressFamily, (value: string) => boolean>> =
  {
    evm: isEvmAddress,
    starknet: isStarknetAddress,
    solana: isSolanaAddress,
    cosmos: isCosmosAddress,
  };

/** Validates a fake address against its namespace's {@link AddressFamily}. */
export function isAddressForFamily(
  family: AddressFamily,
  value: string
): boolean {
  return VALIDATORS[family](value);
}
