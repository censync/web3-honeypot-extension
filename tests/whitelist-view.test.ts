import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildWhitelistView } from '../src/options/whitelistView';

const WHITELIST = [
  'app.uniswap.org',
  'curve.finance',
  'my-dapp.example', // custom
  'aave.com',
  'zzz.example', // custom
];
const CUSTOM = ['my-dapp.example', 'zzz.example'];

test('custom hosts come first, each group sorted alphabetically', () => {
  const view = buildWhitelistView(WHITELIST, CUSTOM, '');
  assert.deepEqual(view.custom, ['my-dapp.example', 'zzz.example']);
  assert.deepEqual(view.default, [
    'aave.com',
    'app.uniswap.org',
    'curve.finance',
  ]);
});

test('a host is custom iff it is in customWhitelist', () => {
  const view = buildWhitelistView(['a.com', 'b.com'], ['b.com'], '');
  assert.deepEqual(view.custom, ['b.com']);
  assert.deepEqual(view.default, ['a.com']);
});

test('the query filters both groups, case-insensitively', () => {
  const view = buildWhitelistView(WHITELIST, CUSTOM, 'EXAMPLE');
  assert.deepEqual(view.custom, ['my-dapp.example', 'zzz.example']);
  assert.deepEqual(view.default, []); // none of the default hosts contain "example"
});

test('a query matching only defaults yields an empty custom group', () => {
  const view = buildWhitelistView(WHITELIST, CUSTOM, 'curve');
  assert.deepEqual(view.custom, []);
  assert.deepEqual(view.default, ['curve.finance']);
});

test('whitespace-only query behaves like no filter', () => {
  const view = buildWhitelistView(WHITELIST, CUSTOM, '   ');
  assert.equal(view.custom.length + view.default.length, WHITELIST.length);
});

test('an empty whitelist yields two empty groups', () => {
  const view = buildWhitelistView([], [], 'anything');
  assert.deepEqual(view, { custom: [], default: [] });
});
