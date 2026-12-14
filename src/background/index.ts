/**
 * Background entry point.
 *
 * Runs as a service worker under Chrome (MV3 `background.service_worker`) and as
 * a non-persistent event page under Firefox (`background.scripts`). All listeners
 * are registered synchronously at top level so the browser can wake the worker.
 *
 * Responsibilities: reconcile persisted state on install/update, keep the
 * injected content scripts registered with the current whitelist as
 * `excludeMatches`, collect visits into per-host statistics, and paint the
 * per-tab toolbar status dot. The in-page `notice` alert is driven by the bridge;
 * its "Add to whitelist…" is confirmed in the options page (TrustRequestHandler).
 */

import browser from 'webextension-polyfill';

import { CONFIG } from '../common/config';
import type { HoneypotConfig } from '../common/config';
import { StorageService } from '../common/storage/StorageService';
import { ConfigRepository } from '../common/storage/ConfigRepository';
import { StatsRepository } from '../common/storage/StatsRepository';
import { InstallService } from './InstallService';
import { RegistrationManager } from './RegistrationManager';
import { ProbeCollector } from './ProbeCollector';
import { TabIndicator } from './TabIndicator';
import { ActionBadgeView } from './ActionBadgeView';
import { OptionsTrustPrompt, TrustRequestHandler } from './TrustRequestHandler';

const local = new StorageService();
const config = new ConfigRepository(local);
const stats = new StatsRepository(local);
const installService = new InstallService(local);
const registration = new RegistrationManager();
const indicator = new TabIndicator(config, stats, new ActionBadgeView());
const collector = new ProbeCollector(stats, indicator);

const trustRequests = new TrustRequestHandler(new OptionsTrustPrompt());

collector.listen();
trustRequests.listen();

function onError(error: unknown): void {
  console.error('[Honeypot]', error);
}

async function syncRegistration(): Promise<void> {
  const { whitelist } = await config.get();
  await registration.sync(whitelist);
}

/** Repaints the toolbar dot for every open tab (startup / whitelist change). */
async function refreshAllTabs(): Promise<void> {
  const tabs = await browser.tabs.query({});
  await Promise.all(
    tabs.map((tab) =>
      tab.id === undefined
        ? Promise.resolve()
        : indicator.refresh(tab.id, tab.url)
    )
  );
}

/** Whether a config write changed the effective whitelist. */
function whitelistChanged(change: browser.Storage.StorageChange): boolean {
  const before = (change.oldValue as Partial<HoneypotConfig> | undefined)
    ?.whitelist;
  const after = (change.newValue as Partial<HoneypotConfig> | undefined)
    ?.whitelist;
  return JSON.stringify(before ?? []) !== JSON.stringify(after ?? []);
}

browser.runtime.onInstalled.addListener(() => {
  void (async () => {
    await installService.actualize();
    await syncRegistration();
    await refreshAllTabs();
  })().catch(onError);
});

browser.runtime.onStartup.addListener(() => {
  void (async () => {
    await syncRegistration();
    await refreshAllTabs();
  })().catch(onError);
});

// Repaint a tab's dot as a document loads (green if trusted; else the host's
// persisted probe color, or cleared). Repainting on the URL change and on
// `complete` too keeps the dot correct where the browser resets tab-specific
// action state when the new document commits (Firefox does).
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== undefined || changeInfo.url !== undefined) {
    void indicator.refresh(tabId, tab.url).catch(onError);
  }
});

// On a whitelist change: re-register content scripts and repaint dots. Other
// config edits (theme, alert level, fake accounts) leave both untouched.
browser.storage.onChanged.addListener((changes, areaName) => {
  const change = changes[CONFIG.storageKeys.local.config];
  if (areaName === 'local' && change && whitelistChanged(change)) {
    void (async () => {
      await syncRegistration();
      await refreshAllTabs();
    })().catch(onError);
  }
});
