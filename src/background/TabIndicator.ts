/**
 * Per-tab toolbar status dot (a colored `action` badge).
 *
 *  - green  = the tab's host is whitelisted (trusted; honeypot yields there)
 *  - red    = a non-trusted host that has probed exactly once (first visit)
 *  - orange = a non-trusted host that has probed more than once (repeat visits)
 *  - none   = no host / a local host / a host that has never probed
 *
 * The color is derived from the whitelist plus the persisted per-host visit
 * count (`visits`, one per page load), so it is correct after a service-worker
 * restart and re-derives cleanly when the whitelist changes — no in-memory
 * per-tab state to lose. The dot is mode-independent (shown in both `silent` and
 * `notice`).
 */

import { CONFIG } from '../common/config';
import type { ConfigSource } from '../common/storage/ConfigRepository';
import type { StatRecord } from '../common/storage/StatsRepository';
import { extractHost, isLocalHost } from '../common/util/host';

/** Reads a single host's visit record (StatsRepository satisfies this). */
export interface VisitLookup {
  get(host: string): Promise<StatRecord | undefined>;
}

/** Renders the per-tab toolbar dot (ActionBadgeView satisfies this). */
export interface BadgeView {
  set(tabId: number, color: string): Promise<void>;
  clear(tabId: number): Promise<void>;
}

export class TabIndicator {
  constructor(
    private readonly config: ConfigSource,
    private readonly stats: VisitLookup,
    private readonly view: BadgeView
  ) {}

  /** Re-evaluates a tab from its URL (navigation, startup, whitelist change). */
  async refresh(tabId: number, url: string | undefined): Promise<void> {
    const host = url ? extractHost(url) : null;
    if (!host || isLocalHost(host)) {
      await this.view.clear(tabId);
      return;
    }
    const { whitelist } = await this.config.get();
    if (whitelist.includes(host)) {
      await this.view.set(tabId, CONFIG.indicator.trusted);
      return;
    }
    const record = await this.stats.get(host);
    if (record && record.visits > 0) {
      await this.view.set(tabId, this.probeColor(record.visits));
      return;
    }
    await this.view.clear(tabId);
  }

  /** A visit was just recorded for this tab: color by the new visit count. */
  async onProbe(tabId: number, visits: number): Promise<void> {
    await this.view.set(tabId, this.probeColor(visits));
  }

  private probeColor(visits: number): string {
    return visits === 1
      ? CONFIG.indicator.firstProbe
      : CONFIG.indicator.repeatProbe;
  }
}
