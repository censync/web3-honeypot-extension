/**
 * Per-host visit statistics.
 *
 * Granularity is the DOMAIN, not the individual call: the content-script bridge
 * deduplicates to one message per (page load × request kind), so a record counts
 * page loads (`visits`, one per load) and, per request kind, the loads in which
 * that kind occurred (`kinds`) — never raw call counts. Each host lives under its
 * own `<statsHostPrefix><host>` key, and an LRU-ordered `statsIndex` lists the
 * known hosts (most-recently-used last); a recorded probe therefore reads/writes
 * only one host record (plus the small index), bounding the per-probe cost
 * regardless of how many hosts exist.
 *
 * Aggregation is the pure {@link foldProbe}; the class adds persistence, LRU
 * eviction at {@link Config.stats.maxHosts}, and the global event summary.
 */

import { CONFIG } from '../config';
import type { RequestKind } from '../config';
import { AsyncQueue } from '../util/AsyncQueue';
import { bumpSummary, EMPTY_SUMMARY } from './statsSummary';
import type { StatsSummary } from './statsSummary';
import type { KeyValueStorage } from './StorageService';

/** Per-request-kind counts (loads in which each kind occurred). */
export type KindCounts = Record<RequestKind, number>;

export interface StatRecord {
  readonly host: string;
  readonly firstSeen: number;
  readonly lastSeen: number;
  /** Page loads of this host that reached for a wallet (one per load). */
  readonly visits: number;
  /** Per-kind breakdown; each kind counted once per load. */
  readonly kinds: KindCounts;
}

export type Stats = Record<string, StatRecord>;

/** A fresh, all-zero kind tally (keys driven by the SSOT taxonomy). */
export function emptyKindCounts(): KindCounts {
  const counts = {} as Record<RequestKind, number>;
  for (const kind of CONFIG.classification.kinds) {
    counts[kind] = 0;
  }
  return counts;
}

/**
 * Folds one classified probe into a host's record. Pure: does not mutate
 * `previous`. Always advances `lastSeen` and bumps the kind counter; bumps the
 * page-load `visits` only when `firstThisLoad` (the first probe of a new load).
 */
export function foldProbe(
  previous: StatRecord | undefined,
  host: string,
  kind: RequestKind,
  firstThisLoad: boolean,
  now: number
): StatRecord {
  const base: StatRecord = previous ?? {
    host,
    firstSeen: now,
    lastSeen: now,
    visits: 0,
    kinds: emptyKindCounts(),
  };
  return {
    host: base.host,
    firstSeen: base.firstSeen,
    lastSeen: now,
    visits: base.visits + (firstThisLoad ? 1 : 0),
    kinds: { ...base.kinds, [kind]: base.kinds[kind] + 1 },
  };
}

export class StatsRepository {
  private readonly queue = new AsyncQueue();

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly maxHosts: number = CONFIG.stats.maxHosts,
    private readonly retentionDays: number = CONFIG.stats.retentionDays
  ) {}

  /**
   * Records one classified probe for a host and, on the first probe of a load,
   * bumps the global Today/Week/Total summary; returns the updated record (its
   * `visits` drives the toolbar dot). Mutations are serialized so concurrent
   * probes cannot interleave the index or summary read-modify-write and drop
   * entries.
   */
  record(
    host: string,
    kind: RequestKind,
    firstThisLoad: boolean,
    now: number
  ): Promise<StatRecord> {
    return this.queue.run(async () => {
      const previous = await this.storage.get<StatRecord>(this.hostKey(host));
      const record = foldProbe(previous, host, kind, firstThisLoad, now);
      // Index first: if the record write then fails, the host is merely listed
      // without a record (getAll skips it, clear reclaims it) rather than left as
      // an unreachable orphan key.
      await this.touchIndex(host);
      await this.storage.set(this.hostKey(host), record);
      if (firstThisLoad) {
        await this.recordSummary(now);
      }
      return record;
    });
  }

  /** Single host record, or undefined if the host has never been probed. */
  get(host: string): Promise<StatRecord | undefined> {
    return this.storage.get<StatRecord>(this.hostKey(host));
  }

  /** Global Today/Week/Total event summary (empty before the first probe). */
  async getSummary(): Promise<StatsSummary> {
    const summary = await this.storage.get<StatsSummary>(
      CONFIG.storageKeys.local.statsSummary
    );
    return summary ?? EMPTY_SUMMARY;
  }

  private async recordSummary(now: number): Promise<void> {
    const summary = await this.storage.get<StatsSummary>(
      CONFIG.storageKeys.local.statsSummary
    );
    await this.storage.set(
      CONFIG.storageKeys.local.statsSummary,
      bumpSummary(summary, now, this.retentionDays)
    );
  }

  async getAll(): Promise<Stats> {
    const index = await this.readIndex();
    const records = await Promise.all(
      index.map((host) => this.storage.get<StatRecord>(this.hostKey(host)))
    );
    const stats: Stats = {};
    index.forEach((host, i) => {
      const record = records[i];
      if (record) {
        stats[host] = record;
      }
    });
    return stats;
  }

  /** Hosts with records, LRU order (most-recently-used last). */
  async hosts(): Promise<string[]> {
    return [...(await this.readIndex())];
  }

  clear(): Promise<void> {
    return this.queue.run(async () => {
      const index = await this.readIndex();
      await Promise.all(
        index.map((host) => this.storage.remove(this.hostKey(host)))
      );
      await this.storage.remove(CONFIG.storageKeys.local.statsIndex);
      await this.storage.remove(CONFIG.storageKeys.local.statsSummary);
    });
  }

  private hostKey(host: string): string {
    return CONFIG.storageKeys.local.statsHostPrefix + host;
  }

  private async readIndex(): Promise<string[]> {
    const index = await this.storage.get<string[]>(
      CONFIG.storageKeys.local.statsIndex
    );
    return index ?? [];
  }

  /** Promotes `host` to most-recently-used and evicts hosts beyond the cap. */
  private async touchIndex(host: string): Promise<void> {
    const index = await this.readIndex();
    const alreadyNewest =
      index.length > 0 &&
      index[index.length - 1] === host &&
      index.length <= this.maxHosts;
    if (alreadyNewest) {
      return;
    }

    const next = index.filter((entry) => entry !== host);
    next.push(host);

    const overflow = next.length - this.maxHosts;
    if (overflow > 0) {
      const evicted = next.splice(0, overflow);
      await Promise.all(
        evicted.map((entry) => this.storage.remove(this.hostKey(entry)))
      );
    }
    await this.storage.set(CONFIG.storageKeys.local.statsIndex, next);
  }
}
