/**
 * Base58 (Bitcoin/Solana alphabet) decoding — dependency-free.
 *
 * Used to turn a configured Solana fake address into the raw `publicKey` bytes a
 * Wallet Standard `WalletAccount` must expose. The bytes are a deterministic
 * decode of the user's own address, not fabricated key material.
 */

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const INDEX: ReadonlyMap<string, number> = new Map(
  [...ALPHABET].map((char, i) => [char, i])
);

/**
 * Decodes a base58 string to its byte array. Throws on a non-alphabet
 * character; callers validate the address first (see `isSolanaAddress`).
 */
export function base58Decode(input: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of input) {
    const value = INDEX.get(char);
    if (value === undefined) {
      throw new Error('Invalid base58 character');
    }
    let carry = value;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  // Each leading '1' encodes a leading zero byte.
  for (let k = 0; k < input.length && input[k] === '1'; k++) {
    bytes.push(0);
  }
  return new Uint8Array(bytes.reverse());
}
