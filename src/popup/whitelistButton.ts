/**
 * Pure decision for the popup's "Add to whitelist" control. Kept separate from
 * the DOM so the rule is unit-testable. The button is actionable only when the
 * active tab is a real, non-local, not-yet-trusted site that has actually probed
 * for a wallet; every other situation maps to a distinct disabled reason.
 */

import { isLocalHost } from '../common/util/host';

export type WhitelistButtonKind =
  | 'add' // actionable: a probed, non-local, non-trusted site
  | 'whitelisted' // already trusted -> honeypot yields here
  | 'local' // local / non-routable resource (never monitored)
  | 'no-detection' // a real site, but it has not touched any wallet
  | 'none'; // no addressable site (browser/extension page)

export function addToWhitelistKind(input: {
  host: string | null;
  whitelisted: boolean;
  hasDetection: boolean;
}): WhitelistButtonKind {
  if (input.host === null) {
    return 'none';
  }
  if (isLocalHost(input.host)) {
    return 'local';
  }
  if (input.whitelisted) {
    return 'whitelisted';
  }
  if (!input.hasDetection) {
    return 'no-detection';
  }
  return 'add';
}
