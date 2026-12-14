/**
 * Message contracts shared across worlds.
 *
 * Flow: MAIN-world provider -> `window.postMessage` (envelope) -> ISOLATED-world
 * bridge -> `runtime.sendMessage` (runtime message) -> service worker collector.
 *
 * The page is untrusted (other scripts can post messages too), so envelopes are
 * validated with the type guards below before being trusted.
 */

import type { RequestKind, WalletNamespace } from '../config';
import { CONFIG } from '../config';
import { isRequestKind } from './classifyProbe';

/** A single observed access to an emulated wallet. */
export interface ProbeEvent {
  /** `detection` for boolean flag reads, `request` for RPC method calls. */
  readonly kind: 'detection' | 'request';
  readonly namespace: WalletNamespace;
  /** The `window.*` key the access came through, e.g. `ethereum`. */
  readonly windowKey: string;
  /** Accessed member: a detection flag (`isMetaMask`) or an RPC method name. */
  readonly member: string;
  /** RPC method, present when `kind === 'request'`. */
  readonly method?: string;
  /** Page-side timestamp (ms since epoch). */
  readonly ts: number;
}

/** Envelope used for `window.postMessage` from the MAIN world to the bridge. */
export interface ProbeMessageEnvelope {
  readonly source: string;
  readonly probe: ProbeEvent;
}

/** Envelope the bridge posts to the MAIN world with the per-namespace accounts. */
export interface ProviderConfigEnvelope {
  readonly source: string;
  readonly accounts: Readonly<Record<WalletNamespace, string>>;
}

/**
 * Runtime message sent from the bridge to the service worker. Statistics are
 * domain-level but typed: the bridge classifies each probe and deduplicates to
 * one message per (page load × kind), so the worker sees each request kind at
 * most once per load. `firstThisLoad` flags the first message of a load — the
 * worker bumps the per-host visit counter and the Today/Week/Total summary on
 * that one, while every message bumps its kind counter. The host is derived
 * authoritatively from the message sender, never from the page.
 */
export interface ProbeRuntimeMessage {
  readonly type: 'probe';
  readonly kind: RequestKind;
  readonly firstThisLoad: boolean;
}

/**
 * Sent by the bridge when the user clicks the banner's "Add to whitelist…". It
 * carries no host: the worker takes the site from the sender tab and asks the
 * user to confirm in the options page (see `common/trustLink.ts`).
 */
export interface TrustRequestMessage {
  readonly type: 'trust-request';
}

const NAMESPACES: ReadonlySet<WalletNamespace> = new Set(
  CONFIG.emulatedWallets.map((wallet) => wallet.namespace)
);

/** Every namespace that has an address slot (canonical list lives in CONFIG). */
const ACCOUNT_NAMESPACES = Object.keys(
  CONFIG.addressFamilies
) as WalletNamespace[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** A string within the CONFIG length bound (caps adversarial page-supplied keys). */
function isBoundedString(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length <= CONFIG.stats.maxMemberLength
  );
}

function isOptionalBoundedString(value: unknown): boolean {
  return value === undefined || isBoundedString(value);
}

function isProbeEvent(value: unknown): value is ProbeEvent {
  if (!isRecord(value)) {
    return false;
  }
  const { kind, namespace, windowKey, member, method, ts } = value;
  return (
    (kind === 'detection' || kind === 'request') &&
    typeof namespace === 'string' &&
    NAMESPACES.has(namespace as WalletNamespace) &&
    isBoundedString(windowKey) &&
    isBoundedString(member) &&
    isOptionalBoundedString(method) &&
    typeof ts === 'number' &&
    Number.isFinite(ts)
  );
}

/** Validates an untrusted `window.postMessage` payload. */
export function isProbeMessageEnvelope(
  value: unknown
): value is ProbeMessageEnvelope {
  return (
    isRecord(value) &&
    value.source === CONFIG.probeMessageSource &&
    isProbeEvent(value.probe)
  );
}

/** Validates a runtime probe message (sent only by our own bridge). */
export function isProbeRuntimeMessage(
  value: unknown
): value is ProbeRuntimeMessage {
  return (
    isRecord(value) &&
    value.type === 'probe' &&
    isRequestKind(value.kind) &&
    typeof value.firstThisLoad === 'boolean'
  );
}

/** Validates a runtime trust request (sent only by our own bridge). */
export function isTrustRequestMessage(
  value: unknown
): value is TrustRequestMessage {
  return isRecord(value) && value.type === 'trust-request';
}

/** Wraps a probe in a tagged envelope for `window.postMessage`. */
export function toProbeEnvelope(probe: ProbeEvent): ProbeMessageEnvelope {
  return { source: CONFIG.probeMessageSource, probe };
}

/** Every known namespace maps to a bounded string (caps page-supplied values). */
function isAccountsRecord(
  value: unknown
): value is Record<WalletNamespace, string> {
  return (
    isRecord(value) &&
    ACCOUNT_NAMESPACES.every((namespace) => isBoundedString(value[namespace]))
  );
}

/** Validates an untrusted provider-config envelope (bridge -> MAIN world). */
export function isProviderConfigEnvelope(
  value: unknown
): value is ProviderConfigEnvelope {
  return (
    isRecord(value) &&
    value.source === CONFIG.configMessageSource &&
    isAccountsRecord(value.accounts)
  );
}

/** Wraps the configured accounts for `window.postMessage` (bridge -> MAIN world). */
export function toConfigEnvelope(
  accounts: Readonly<Record<WalletNamespace, string>>
): ProviderConfigEnvelope {
  return { source: CONFIG.configMessageSource, accounts };
}
