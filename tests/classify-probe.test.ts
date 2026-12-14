import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyProbe,
  isRequestKind,
} from '../src/common/messaging/classifyProbe';
import type { ProbeEvent } from '../src/common/messaging/messages';
import type { WalletNamespace } from '../src/common/config';

function detection(
  namespace: WalletNamespace,
  windowKey: string,
  member: string
): ProbeEvent {
  return { kind: 'detection', namespace, windowKey, member, ts: 1 };
}

function request(
  namespace: WalletNamespace,
  windowKey: string,
  method: string
): ProbeEvent {
  return {
    kind: 'request',
    namespace,
    windowKey,
    member: method,
    method,
    ts: 1,
  };
}

test('every detection probe is presence, regardless of namespace', () => {
  assert.equal(
    classifyProbe(detection('evm', 'ethereum', 'isMetaMask')),
    'presence'
  );
  assert.equal(
    classifyProbe(detection('cosmos', 'keplr', 'enable')),
    'presence'
  );
  assert.equal(
    classifyProbe(detection('starknet', 'starknet_argentX', 'account')),
    'presence'
  );
});

test('EVM RPC methods map to their kind', () => {
  const cases: [string, string][] = [
    ['eth_accounts', 'address'],
    ['eth_requestAccounts', 'address'],
    ['eth_chainId', 'chainId'],
    ['net_version', 'chainId'],
    ['personal_sign', 'signature'],
    ['eth_signTypedData_v4', 'signature'],
    ['eth_sendTransaction', 'transaction'],
    ['eth_sendRawTransaction', 'transaction'],
  ];
  for (const [method, kind] of cases) {
    assert.equal(
      classifyProbe(request('evm', 'ethereum', method)),
      kind,
      method
    );
  }
});

test('non-EVM API methods map through the same table', () => {
  const cases: [WalletNamespace, string, string, string][] = [
    ['cosmos', 'keplr', 'enable', 'address'],
    ['cosmos', 'keplr', 'getKey', 'address'],
    ['cosmos', 'keplr', 'getOfflineSigner', 'address'],
    ['cosmos', 'keplr', 'signAmino', 'signature'],
    ['cosmos', 'keplr', 'sendTx', 'transaction'],
    ['starknet', 'starknet_braavos', 'signMessage', 'signature'],
    ['starknet', 'starknet_argentX', 'execute', 'transaction'],
  ];
  for (const [ns, key, method, kind] of cases) {
    assert.equal(
      classifyProbe(request(ns, key, method)),
      kind,
      `${key}.${method}`
    );
  }
});

test('unknown invoked methods fold into other', () => {
  assert.equal(
    classifyProbe(request('evm', 'ethereum', 'eth_getBalance')),
    'other'
  );
  assert.equal(
    classifyProbe(request('starknet', 'starknet_argentX', 'request')),
    'other'
  );
  assert.equal(
    classifyProbe(request('cosmos', 'keplr', 'experimentalSuggestChain')),
    'other'
  );
});

test('isRequestKind validates against the SSOT taxonomy', () => {
  for (const kind of [
    'presence',
    'address',
    'chainId',
    'signature',
    'transaction',
    'other',
  ]) {
    assert.equal(isRequestKind(kind), true, kind);
  }
  for (const bad of ['', 'PRESENCE', 'sign', 'tx', 42, null, undefined, {}]) {
    assert.equal(isRequestKind(bad), false, JSON.stringify(bad));
  }
});

test('Object.prototype member names classify as other, never as a prototype value', () => {
  for (const method of [
    'constructor',
    'toString',
    'valueOf',
    'hasOwnProperty',
    '__proto__',
    '__defineGetter__',
  ]) {
    assert.equal(classifyProbe(request('evm', 'ethereum', method)), 'other');
  }
});

test('standard batched-call, Starknet wallet API and SIWS methods are classified', () => {
  assert.equal(
    classifyProbe(request('evm', 'ethereum', 'wallet_sendCalls')),
    'transaction'
  );
  assert.equal(
    classifyProbe(
      request('starknet', 'starknet_argentX', 'wallet_addInvokeTransaction')
    ),
    'transaction'
  );
  assert.equal(
    classifyProbe(
      request('starknet', 'starknet_argentX', 'wallet_signTypedData')
    ),
    'signature'
  );
  assert.equal(
    classifyProbe(
      request('starknet', 'starknet_argentX', 'wallet_requestChainId')
    ),
    'chainId'
  );
  assert.equal(
    classifyProbe(request('solana', 'solana', 'signIn')),
    'signature'
  );
});
