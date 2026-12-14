import browser from 'webextension-polyfill';

import { ConfigRepository } from '../../common/storage/ConfigRepository';
import { StatsRepository } from '../../common/storage/StatsRepository';
import { StorageService } from '../../common/storage/StorageService';
import { extractHost } from '../../common/util/host';
import { bindTheme } from '../../ui/theme';
import { PopupApp } from '../PopupApp';

/** Active tab host (url is available via the <all_urls> host permission). */
async function activeHost(): Promise<string | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.url ? extractHost(tab.url) : null;
}

async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) {
    return;
  }
  const local = new StorageService();
  const config = new ConfigRepository(local);
  bindTheme(config);
  const app = new PopupApp(
    root,
    config,
    new StatsRepository(local),
    // Pass the promise (not awaited): the host query overlaps the data reads in
    // render(), and a transient tabs.query failure can't blank the popup.
    activeHost(),
    () => void browser.runtime.openOptionsPage()
  );
  // Paint a usable shell immediately, then fill it with data.
  app.renderSkeleton();
  await app.render();
}

// The skeleton is already painted, so a failed data load leaves a usable popup
// rather than a blank one; surface the error for diagnosis instead of swallowing.
void main().catch((error) => {
  console.warn('[Honeypot] popup init failed', error);
});
