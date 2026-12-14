/**
 * ISOLATED-world bridge content script.
 *
 * Two jobs: (1) listen for probe envelopes posted by the MAIN-world provider,
 * classify each into a request kind and report it to the service worker at most
 * once per (page load × kind) — statistics are domain-level but typed: many calls
 * of the same kind in one load count once; reloading the page is a new load and
 * counts again (this script is re-injected at every `document_start`, so
 * `sentKinds` resets naturally); (2) read the configured per-namespace fake
 * accounts from storage and deliver them to the MAIN-world provider, which the
 * page cannot reach directly.
 */

import browser from 'webextension-polyfill';

import {
  isProbeMessageEnvelope,
  toConfigEnvelope,
} from '../common/messaging/messages';
import type {
  ProbeRuntimeMessage,
  TrustRequestMessage,
} from '../common/messaging/messages';
import { classifyProbe } from '../common/messaging/classifyProbe';
import type { RequestKind } from '../common/config';
import { ConfigRepository } from '../common/storage/ConfigRepository';
import { StorageService } from '../common/storage/StorageService';
import { isLocalHost } from '../common/util/host';
import { NoticeBanner } from './NoticeBanner';

const config = new ConfigRepository(new StorageService());
const banner = new NoticeBanner(() => {
  const message: TrustRequestMessage = { type: 'trust-request' };
  void browser.runtime.sendMessage(message).catch(() => undefined);
});

/**
 * Resolves once the document is shown to the user. A page prerendered by the
 * browser (speculation rules) runs content scripts before the user ever opens
 * it, so its probes are held until activation — a prerender that is never
 * opened is never counted.
 */
const activated: Promise<void> = (
  document as Document & { readonly prerendering?: boolean }
).prerendering
  ? new Promise((resolve) => {
      document.addEventListener('prerenderingchange', () => resolve(), {
        once: true,
      });
    })
  : Promise.resolve();

/** Request kinds already reported during this page load (dedup per kind). */
const sentKinds = new Set<RequestKind>();

// Local / intranet hosts that excludeMatches cannot express (private IPs,
// single-label names) are out of scope: report nothing and show no banner.
const inScope = !isLocalHost(window.location.hostname);

window.addEventListener('message', (event: MessageEvent) => {
  if (!inScope || event.source !== window) {
    return;
  }
  if (!isProbeMessageEnvelope(event.data)) {
    return;
  }
  const kind = classifyProbe(event.data.probe);
  if (sentKinds.has(kind)) {
    return;
  }
  const firstThisLoad = sentKinds.size === 0;
  sentKinds.add(kind);
  const message: ProbeRuntimeMessage = { type: 'probe', kind, firstThisLoad };
  void activated.then(() => {
    // Fire-and-forget: a lost statistic must never break the page.
    void browser.runtime.sendMessage(message).catch(() => undefined);
    if (firstThisLoad) {
      void maybeNotify();
    }
  });
});

/** In `notice` mode, show the in-page banner once (top frame only). */
async function maybeNotify(): Promise<void> {
  if (window.top !== window) {
    return;
  }
  const { notificationLevel } = await config.get();
  if (notificationLevel !== 'notice') {
    return;
  }
  banner.show(window.location.hostname.toLowerCase());
}

// Deliver the configured fake accounts to the MAIN-world provider (which starts
// from the CONFIG defaults until this arrives). Applies to this page load only.
void config
  .get()
  .then((current) => {
    window.postMessage(toConfigEnvelope(current.accounts), '/');
  })
  .catch(() => undefined);
