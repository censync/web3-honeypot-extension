import { test } from 'node:test';
import assert from 'node:assert/strict';

import { base58Decode } from '../src/common/util/base58';

test('base58Decode maps leading 1s to leading zero bytes', () => {
  // 32 ones -> 32 zero bytes (the all-zero Solana address).
  const zeros = base58Decode('1'.repeat(32));
  assert.equal(zeros.length, 32);
  assert.ok(zeros.every((b) => b === 0));
});

test('base58Decode of a 32-byte key yields 32 bytes', () => {
  const bytes = base58Decode('So11111111111111111111111111111111111111112');
  assert.equal(bytes.length, 32);
});

test('base58Decode throws on a non-alphabet character', () => {
  assert.throws(() => base58Decode('invalid0OIl'));
});
