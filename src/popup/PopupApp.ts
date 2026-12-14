/**
 * Compact popup (vanilla DOM, no framework).
 *
 * Shows the at-a-glance event counters (Today / Week / Total) and a single
 * primary action for the active tab — "Add to whitelist", enabled only when the
 * site is a real, non-local, not-yet-trusted host that has actually probed for a
 * wallet (see {@link addToWhitelistKind}). A gear opens the full options page;
 * all management (per-host activity, settings, theme, whitelist) lives there.
 */

import type { ConfigRepository } from '../common/storage/ConfigRepository';
import type { StatsRepository } from '../common/storage/StatsRepository';
import { summarize } from '../common/storage/statsSummary';
import { button, el } from '../ui/dom';
import { addToWhitelistKind } from './whitelistButton';
import type { WhitelistButtonKind } from './whitelistButton';

/** Disabled-state labels; the `add` state is the only actionable one. */
const BUTTON_LABEL: Record<WhitelistButtonKind, string> = {
  add: '+ Add to whitelist',
  whitelisted: '✓ Whitelisted — honeypot off here',
  local: 'Local resource — not monitored',
  'no-detection': 'No wallet access detected',
  none: 'No active site',
};

const EMPTY_TOTALS = { today: 0, week: 0, total: 0 } as const;

export class PopupApp {
  /** Resolved from the host promise on the first render. */
  private currentHost: string | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly config: ConfigRepository,
    private readonly stats: StatsRepository,
    private readonly hostPromise: Promise<string | null>,
    private readonly onOpenSettings: () => void
  ) {}

  /**
   * Paints a static shell synchronously, before any storage/tabs I/O, so the
   * popup window is never blank while the data loads (or if that load fails). The
   * real data replaces it in {@link render}.
   */
  renderSkeleton(): void {
    this.root.replaceChildren(
      this.renderHeader(),
      this.renderStats(EMPTY_TOTALS),
      this.renderSitePlaceholder()
    );
  }

  async render(): Promise<void> {
    // All reads overlap: the active-tab host query runs alongside the config and
    // summary reads, and the per-host record is chained off the same host promise.
    const [config, summary, host, record] = await Promise.all([
      this.config.get(),
      this.stats.getSummary(),
      this.hostPromise,
      this.hostPromise.then((h) =>
        h ? this.stats.get(h) : Promise.resolve(undefined)
      ),
    ]);
    this.currentHost = host;
    const totals = summarize(summary, Date.now());
    const kind = addToWhitelistKind({
      host,
      whitelisted: host !== null && config.whitelist.includes(host),
      hasDetection: record !== undefined && record.visits > 0,
    });

    this.root.replaceChildren(
      this.renderHeader(),
      this.renderStats(totals),
      this.renderSite(kind)
    );
  }

  /** Re-renders after a mutation; errors are swallowed (popup is best-effort). */
  private after(action: Promise<unknown>): void {
    void action.then(() => this.render()).catch(() => undefined);
  }

  private renderHeader(): HTMLElement {
    const gear = button('⚙', () => this.onOpenSettings(), 'gear');
    gear.title = 'Settings';
    return el('header', { className: 'header row row--between' }, [
      el('span', { className: 'brand', text: 'Web3 Honeypot' }),
      gear,
    ]);
  }

  private renderStats(totals: {
    today: number;
    week: number;
    total: number;
  }): HTMLElement {
    return el('section', { className: 'stats' }, [
      this.stat('Today', totals.today),
      this.stat('Week', totals.week),
      this.stat('Total', totals.total),
    ]);
  }

  private stat(label: string, value: number): HTMLElement {
    return el('div', { className: 'stat' }, [
      el('div', { className: 'stat-num', text: String(value) }),
      el('div', { className: 'stat-label', text: label }),
    ]);
  }

  /** A disabled site panel shown in the skeleton until real data loads. */
  private renderSitePlaceholder(): HTMLElement {
    const action = button('…', () => undefined, 'btn btn--add');
    action.disabled = true;
    return el('section', { className: 'site-panel' }, [action]);
  }

  private renderSite(kind: WhitelistButtonKind): HTMLElement {
    const panel = el('section', { className: 'site-panel' });
    if (this.currentHost) {
      panel.append(
        el('div', {
          className: 'current-host',
          text: this.currentHost,
          title: this.currentHost,
        })
      );
    }

    const action = button(
      BUTTON_LABEL[kind],
      () => {
        if (kind === 'add' && this.currentHost) {
          this.after(this.config.addToWhitelist(this.currentHost));
        }
      },
      'btn btn--add'
    );
    action.disabled = kind !== 'add';
    panel.append(action);
    return panel;
  }
}
