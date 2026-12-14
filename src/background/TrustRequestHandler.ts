/**
 * Turns a banner "Add to whitelist…" click into a confirmation in extension UI.
 *
 * The site to trust is the sender tab's top-level host — never a value from the
 * page — and nothing is whitelisted here: the options page is opened with that
 * host in its fragment and the user confirms there, where the page cannot
 * interfere (click-jacking of the in-page banner is therefore harmless).
 */

import browser from 'webextension-polyfill';

import { isTrustRequestMessage } from '../common/messaging/messages';
import { trustHash } from '../common/trustLink';
import { extractHost, isLocalHost } from '../common/util/host';
import type { ProbeSender } from './ProbeCollector';

/** Opens the confirmation UI for a host (OptionsTrustPrompt is the real one). */
export interface TrustPrompt {
  open(host: string, openerTabId: number | undefined): Promise<void>;
}

/** Opens the options page in a new tab, next to the site, asking to trust it. */
export class OptionsTrustPrompt implements TrustPrompt {
  async open(host: string, openerTabId: number | undefined): Promise<void> {
    await browser.tabs.create({
      url:
        browser.runtime.getURL('src/options/main/options.html') +
        trustHash(host),
      openerTabId,
    });
  }
}

export class TrustRequestHandler {
  constructor(private readonly prompt: TrustPrompt) {}

  /** Registers the runtime message listener (call synchronously at top level). */
  listen(): void {
    browser.runtime.onMessage.addListener(
      (message: unknown, sender: browser.Runtime.MessageSender): undefined => {
        void this.handle(message, sender).catch((error: unknown) => {
          console.error('[Honeypot] failed to open the trust prompt', error);
        });
        return undefined;
      }
    );
  }

  async handle(message: unknown, sender: ProbeSender): Promise<void> {
    if (!isTrustRequestMessage(message)) {
      return;
    }
    const host = extractHost(sender.tab?.url ?? '');
    if (!host || isLocalHost(host)) {
      return;
    }
    await this.prompt.open(host, sender.tab?.id);
  }
}
