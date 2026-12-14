import { test } from 'node:test';
import assert from 'node:assert/strict';

import { uuidv4 } from '../src/common/util/uuid';

test('uuidv4 has the canonical 8-4-4-4-12 shape', () => {
  assert.match(
    uuidv4(),
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
  );
});

test('uuidv4 encodes version 4 and the RFC 4122 variant', () => {
  const id = uuidv4();
  assert.equal(id[14], '4');
  assert.ok(['8', '9', 'a', 'b'].includes(id[19]));
});

test('uuidv4 does not collide across many draws', () => {
  const ids = new Set(Array.from({ length: 1000 }, () => uuidv4()));
  assert.equal(ids.size, 1000);
});
