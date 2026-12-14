/**
 * Host utilities.
 *
 * The honeypot matches sites by exact host (hostname only, no scheme or port;
 * subdomains are distinct). These helpers centralize that policy.
 */

/**
 * Extracts the lower-cased host from a URL or origin string.
 *
 * Returns `null` for inputs that have no host (e.g. `about:blank`, `data:` URLs)
 * or that are not parseable. The `URL` constructor is the standard way to detect
 * a non-parseable URL, so the surrounding try/catch is input validation, not an
 * error-suppressing fallback.
 */
export function extractHost(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return parsed.hostname ? parsed.hostname.toLowerCase() : null;
}

/**
 * Builds a content-script match pattern covering all schemes and ports of an
 * exact host, e.g. `example.com` -> `*://example.com/*`. Subdomains are not
 * included, per the exact-host policy.
 */
export function hostMatchPattern(host: string): string {
  return `*://${host}/*`;
}

/**
 * Classifies a host as local / non-routable: the honeypot neither injects on it
 * nor records probes from it (local development and intranet are out of scope).
 *
 * Local means any of: a single-label host with no dot (`localhost`, intranet
 * names, the bracketed IPv6 loopback `[::1]` / `::1`); the `.local` (mDNS) or
 * `.localhost` suffix; or a loopback/private IPv4 address (`127.0.0.0/8`,
 * `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`). The argument must already be
 * a bare hostname (see {@link extractHost}).
 */
export function isLocalHost(host: string): boolean {
  const h = host.toLowerCase();
  if (!h.includes('.')) {
    return true;
  }
  if (h.endsWith('.local') || h.endsWith('.localhost')) {
    return true;
  }
  return isPrivateIpv4(h);
}

/**
 * Validates a bare, dotted hostname for free-text whitelist input: lower-case
 * labels, at least one dot, an alphabetic TLD, total length within DNS limits.
 * Single-label and local hosts are rejected (they are out of scope anyway). The
 * caller is expected to lower-case/trim first.
 */
const HOSTNAME =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

export function isHostname(value: string): boolean {
  return HOSTNAME.test(value);
}

/** True for loopback/private IPv4 literals (127/8, 10/8, 172.16/12, 192.168/16). */
function isPrivateIpv4(host: string): boolean {
  const octets = host.split('.');
  if (octets.length !== 4 || !octets.every((o) => /^\d{1,3}$/.test(o))) {
    return false;
  }
  const [a, b] = octets.map((o) => Number(o));
  if (a > 255 || b > 255) {
    return false;
  }
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}
