/**
 * Receives visit messages from the bridge and records them as per-host
 * statistics. The host is derived from the message sender (authoritative), never
 * from the untrusted page payload. After recording, the sender tab's toolbar dot
 * is updated via the observer — but only when the probing frame belongs to the
 * tab's own (top-level) host: the dot describes the site in the address bar, so
 * a third-party iframe probing on a trusted page must not repaint it.
 */

import browser from 'webextension-polyfill';

import { isProbeRuntimeMessage } from '../common/messaging/messages';
import { extractHost, isLocalHost } from '../common/util/host';
import type { StatsRepository } from '../common/storage/StatsRepository';

/** Notified of each recorded visit's tab + visit count (TabIndicator satisfies this). */
export interface VisitObserver {
  onProbe(tabId: number, visits: number): Promise<void>;
}

/** The parts of `runtime.MessageSender` the collector relies on. */
export interface ProbeSender {
  /** URL of the frame that sent the message (the probing document). */
  readonly url?: string;
  readonly tab?: {
    readonly id?: number;
    /** Top-level URL of the tab. */
    readonly url?: string;
  };
}

export class ProbeCollector {
  constructor(
    private readonly stats: StatsRepository,
    private readonly observer: VisitObserver
  ) {}

  /** Registers the runtime message listener (call synchronously at top level). */
  listen(): void {
    browser.runtime.onMessage.addListener(
      (message: unknown, sender: browser.Runtime.MessageSender): undefined => {
        void this.handle(message, sender).catch((error: unknown) => {
          console.error('[Honeypot] failed to record a probe', error);
        });
        return undefined;
      }
    );
  }

  async handle(
    message: unknown,
    sender: ProbeSender,
    now: number = Date.now()
  ): Promise<void> {
    if (!isProbeRuntimeMessage(message)) {
      return;
    }
    const host = extractHost(sender.url ?? '');
    // Local/non-routable hosts are out of scope: the honeypot does not record
    // them. This is the authoritative gate (match-pattern excludeMatches in
    // RegistrationManager only covers the patterns it can express).
    if (!host || isLocalHost(host)) {
      return;
    }
    const record = await this.stats.record(
      host,
      message.kind,
      message.firstThisLoad,
      now
    );
    const tabId = sender.tab?.id;
    const tabHost = extractHost(sender.tab?.url ?? '');
    if (tabId !== undefined && tabHost === host) {
      await this.observer.onProbe(tabId, record.visits);
    }
  }
}
