/**
 * Global event summary backing the popup's Today / Week / Total counters.
 *
 * Per-host records (StatsRepository) answer "which sites probed and how"; this
 * small companion answers "how many probe events, by recent day". It is a single
 * `{ total, daily }` blob: `total` is the all-time event count and `daily` maps a
 * local calendar day (`YYYY-MM-DD`) to that day's count, pruned to a fixed window
 * so it never grows without bound. All functions here are pure and take the clock
 * (`now`) as an argument, so they are deterministic and unit-testable.
 */

/** Persisted shape of the event summary. */
export interface StatsSummary {
  /** All-time probe-event count. */
  readonly total: number;
  /** Local-day (`YYYY-MM-DD`) -> events recorded that day. */
  readonly daily: Readonly<Record<string, number>>;
}

/** Rolling window, in days (inclusive of today), reported as "Week". */
const WEEK_DAYS = 7;

/** The empty summary used before any event is recorded. */
export const EMPTY_SUMMARY: StatsSummary = { total: 0, daily: {} };

/** Local calendar-day key (`YYYY-MM-DD`) for a timestamp. */
export function dateKey(now: number): string {
  return dateKeyOf(new Date(now));
}

/** The `n` most recent local-day keys, newest first (today, yesterday, …). */
export function lastNDateKeys(now: number, n: number): string[] {
  const keys: string[] = [];
  const day = new Date(now);
  for (let i = 0; i < n; i += 1) {
    keys.push(dateKeyOf(day));
    // Step whole calendar days (DST-safe; never subtract fixed milliseconds).
    day.setDate(day.getDate() - 1);
  }
  return keys;
}

/**
 * Folds one event into the summary at time `now`: bumps the all-time total and
 * today's bucket, then drops buckets older than `retentionDays`. Pure — returns a
 * new summary and never mutates the input.
 */
export function bumpSummary(
  summary: StatsSummary | undefined,
  now: number,
  retentionDays: number
): StatsSummary {
  const base = summary ?? EMPTY_SUMMARY;
  const today = dateKey(now);
  const kept = lastNDateKeys(now, retentionDays);
  const oldestKept = kept[kept.length - 1];

  const daily: Record<string, number> = {};
  for (const [key, count] of Object.entries(base.daily)) {
    if (key >= oldestKept) {
      daily[key] = count;
    }
  }
  daily[today] = (daily[today] ?? 0) + 1;

  return { total: base.total + 1, daily };
}

/** Derives the Today / Week / Total counts from a summary at time `now`. */
export function summarize(
  summary: StatsSummary,
  now: number
): { today: number; week: number; total: number } {
  const today = summary.daily[dateKey(now)] ?? 0;
  const week = lastNDateKeys(now, WEEK_DAYS).reduce(
    (sum, key) => sum + (summary.daily[key] ?? 0),
    0
  );
  return { today, week, total: summary.total };
}

function dateKeyOf(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
