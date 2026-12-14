import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  isAddressForFamily,
  isCosmosAddress,
  isEvmAddress,
  isSolanaAddress,
  isStarknetAddress,
} from '../src/common/util/address';

test('isEvmAddress accepts a 0x-prefixed 40-hex string', () => {
  assert.ok(isEvmAddress('0xb8c1dAb69724da9d3225F14bfD76Ae97bB92BFda'));
  assert.ok(isEvmAddress('0x0000000000000000000000000000000000000000'));
});

test('isEvmAddress rejects malformed values', () => {
  assert.equal(isEvmAddress('b8c1dAb69724da9d3225F14bfD76Ae97bB92BFda'), false); // no 0x
  assert.equal(isEvmAddress('0x123'), false); // too short
  assert.equal(isEvmAddress(`0x${'a'.repeat(41)}`), false); // too long
  assert.equal(
    isEvmAddress('0xZZZc1dAb69724da9d3225F14bfD76Ae97bB92BF'),
    false
  ); // non-hex
  assert.equal(isEvmAddress(''), false);
});

test('isStarknetAddress accepts a felt (0x + 1..64 hex)', () => {
  assert.ok(isStarknetAddress(`0x${'a'.repeat(64)}`));
  assert.ok(isStarknetAddress('0x4'));
  assert.equal(isStarknetAddress(`0x${'a'.repeat(65)}`), false); // too long
  assert.equal(isStarknetAddress('0x'), false); // no digits
  assert.equal(isStarknetAddress('4'), false); // no 0x
});

test('isSolanaAddress accepts base58 32..44 chars (no 0/O/I/l)', () => {
  assert.ok(isSolanaAddress('11111111111111111111111111111111')); // 32
  assert.ok(isSolanaAddress('So11111111111111111111111111111111111111112')); // 43
  assert.equal(isSolanaAddress(`0OIl${'1'.repeat(28)}`), false); // forbidden chars
  assert.equal(isSolanaAddress('abc'), false); // too short
  assert.equal(isSolanaAddress('1'.repeat(45)), false); // too long
});

test('isCosmosAddress accepts bech32 shape, rejects wrong families', () => {
  assert.ok(isCosmosAddress('cosmos1qypqxpq9qcrsszg2pvxq6rs0zqg3yyc5lzv7xz'));
  assert.ok(isCosmosAddress('osmo1qqqqqqqqqqq'));
  assert.equal(isCosmosAddress('cosmos1b'), false); // 'b' not in data charset + too short
  assert.equal(isCosmosAddress('COSMOS1QYP'), false); // uppercase HRP
  assert.equal(
    isCosmosAddress('0xb8c1dAb69724da9d3225F14bfD76Ae97bB92BFda'),
    false
  ); // an EVM address
});

test('isAddressForFamily dispatches to the right validator', () => {
  assert.ok(
    isAddressForFamily('evm', '0xb8c1dAb69724da9d3225F14bfD76Ae97bB92BFda')
  );
  assert.ok(isAddressForFamily('starknet', '0x4'));
  assert.ok(isAddressForFamily('cosmos', 'cosmos1qypqxpq9qcrsszg2pvxq'));
  assert.ok(
    isAddressForFamily('solana', 'So11111111111111111111111111111111111111112')
  );
  // Cross-family paste is rejected.
  assert.equal(
    isAddressForFamily('cosmos', '0xb8c1dAb69724da9d3225F14bfD76Ae97bB92BFda'),
    false
  );
});
