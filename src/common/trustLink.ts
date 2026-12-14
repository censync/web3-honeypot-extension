/**
 * The "trust this site?" hand-off from the in-page banner to the options page.
 *
 * The banner lives in a page the site controls (it can hide, move or overlay the
 * banner's host element), so a click there must never change the whitelist by
 * itself. Instead the worker opens the options page with the site's host in the
 * URL fragment and the user confirms there, in extension-owned UI. These pure
 * helpers build and parse that fragment.
 */

import { isHostname } from './util/host';

const PREFIX = '#trust=';

/** URL fragment asking the options page to confirm trusting `host`. */
export function trustHash(host: string): string {
  return PREFIX + encodeURIComponent(host);
}

/** The host a fragment asks to trust, or null if it is absent or malformed. */
export function parseTrustHash(hash: string): string | null {
  if (!hash.startsWith(PREFIX)) {
    return null;
  }
  let host: string;
  try {
    host = decodeURIComponent(hash.slice(PREFIX.length)).toLowerCase();
  } catch {
    return null;
  }
  return isHostname(host) ? host : null;
}
