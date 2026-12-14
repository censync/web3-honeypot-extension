/**
 * Pure classification of a probe into a coarse {@link RequestKind}.
 *
 * The taxonomy and the method→kind table are the single source of truth in
 * `CONFIG.classification`; this function only applies them:
 *
 * - a detection probe (`kind: 'detection'`) is always `presence` — it is a check
 *   that the wallet exists, not an operation;
 * - an invoked method (`kind: 'request'`) is looked up by its method name (the RPC
 *   method for EVM, the API method name for non-EVM); anything not in the table —
 *   including methods whose detail we cannot observe — folds into `other`.
 */

import { CONFIG } from '../config';
import type { RequestKind } from '../config';
import type { ProbeEvent } from './messages';

/**
 * The method table as a Map: the method name is page-controlled, and a plain
 * object lookup would resolve `constructor`, `toString`, `__proto__`… to
 * `Object.prototype` members instead of a kind.
 */
const METHOD_KINDS: ReadonlyMap<string, RequestKind> = new Map(
  Object.entries(CONFIG.classification.methodKinds)
);

export function classifyProbe(probe: ProbeEvent): RequestKind {
  if (probe.kind === 'detection') {
    return 'presence';
  }
  return METHOD_KINDS.get(probe.method ?? probe.member) ?? 'other';
}

/** Type guard for an untrusted string claiming to be a {@link RequestKind}. */
export function isRequestKind(value: unknown): value is RequestKind {
  return (
    typeof value === 'string' &&
    (CONFIG.classification.kinds as readonly string[]).includes(value)
  );
}
