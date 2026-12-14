import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  isProbeMessageEnvelope,
  isProbeRuntimeMessage,
  isProviderConfigEnvelope,
  toConfigEnvelope,
  toProbeEnvelope,
} from '../src/common/messaging/messages';
import type { ProbeEvent } from '../src/common/messaging/messages';
import { CONFIG } from '../src/common/config';

function probe(overrides: Partial<ProbeEvent> = {}): ProbeEvent {
  return {
    kind: 'detection',
    namespace: 'evm',
    windowKey: 'ethereum',
    member: 'isMetaMask',
    ts: 1,
    ...overrides,
  };
}

test('a well-formed envelope passes the guard', () => {
  assert.ok(isProbeMessageEnvelope(toProbeEnvelope(probe())));
});

test('envelope guard rejects foreign sources and malformed payloads', () => {
  assert.equal(isProbeMessageEnvelope(null), false);
  assert.equal(isProbeMessageEnvelope({ source: 'x', probe: probe() }), false);
  assert.equal(
    isProbeMessageEnvelope({ source: CONFIG.probeMessageSource }),
    false
  );
});

test('envelope guard rejects unknown namespaces and non-finite timestamps', () => {
  const badNamespace = {
    source: CONFIG.probeMessageSource,
    probe: { ...probe(), namespace: 'btc' },
  };
  const badTs = {
    source: CONFIG.probeMessageSource,
    probe: { ...probe(), ts: Number.NaN },
  };
  assert.equal(isProbeMessageEnvelope(badNamespace), false);
  assert.equal(isProbeMessageEnvelope(badTs), false);
});

test('envelope guard rejects over-long member strings (storage-bloat cap)', () => {
  const tooLong = 'a'.repeat(CONFIG.stats.maxMemberLength + 1);
  assert.equal(
    isProbeMessageEnvelope(toProbeEnvelope(probe({ member: tooLong }))),
    false
  );
});

test('runtime probe message guard requires a valid kind and the load flag', () => {
  assert.ok(
    isProbeRuntimeMessage({
      type: 'probe',
      kind: 'address',
      firstThisLoad: true,
    })
  );
  // Missing/invalid fields are rejected.
  assert.equal(isProbeRuntimeMessage({ type: 'probe' }), false);
  assert.equal(
    isProbeRuntimeMessage({
      type: 'probe',
      kind: 'bogus',
      firstThisLoad: true,
    }),
    false
  );
  assert.equal(
    isProbeRuntimeMessage({ type: 'probe', kind: 'address' }),
    false
  );
  assert.equal(isProbeRuntimeMessage({ type: 'nope' }), false);
  assert.equal(isProbeRuntimeMessage(null), false);
});

test('provider-config envelope guard', () => {
  const accounts = CONFIG.defaults.accounts;
  assert.ok(isProviderConfigEnvelope(toConfigEnvelope(accounts)));
  // Wrong source tag.
  assert.equal(isProviderConfigEnvelope({ source: 'x', accounts }), false);
  // A non-string value for a known namespace is rejected.
  assert.equal(
    isProviderConfigEnvelope({
      source: CONFIG.configMessageSource,
      accounts: { ...accounts, evm: 123 },
    }),
    false
  );
  // A missing namespace key is rejected.
  assert.equal(
    isProviderConfigEnvelope({
      source: CONFIG.configMessageSource,
      accounts: { evm: '0xabc' },
    }),
    false
  );
  assert.equal(isProviderConfigEnvelope(null), false);
});
