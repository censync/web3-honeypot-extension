/**
 * Pure view model for the options whitelist: splits the effective whitelist into
 * custom-first then default groups, each alphabetically sorted and filtered by a
 * case-insensitive substring query.
 *
 * Origin is taken from `customWhitelist` (the stored marker): a host is `custom`
 * when it is in that set, otherwise `default`. The honeypot's matching set is the
 * full `whitelist`; this only shapes how it is presented.
 */

export interface WhitelistView {
  /** User-added hosts (removable), alphabetical, filtered. */
  readonly custom: readonly string[];
  /** Seeded hosts (protected), alphabetical, filtered. */
  readonly default: readonly string[];
}

export function buildWhitelistView(
  whitelist: readonly string[],
  customWhitelist: readonly string[],
  query: string
): WhitelistView {
  const customHosts = new Set(customWhitelist);
  const needle = query.trim().toLowerCase();
  const matches = (host: string): boolean =>
    needle === '' || host.includes(needle);

  const custom: string[] = [];
  const defaults: string[] = [];
  for (const host of whitelist) {
    if (!matches(host)) {
      continue;
    }
    (customHosts.has(host) ? custom : defaults).push(host);
  }
  custom.sort();
  defaults.sort();
  return { custom, default: defaults };
}
