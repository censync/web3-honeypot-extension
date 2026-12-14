import browser from 'webextension-polyfill';

import type { BadgeView } from './TabIndicator';

/** A filled bullet so the (colored) badge renders; empty text hides the badge. */
const DOT = '●';

/** {@link BadgeView} backed by the MV3 `action` toolbar button, per tab. */
export class ActionBadgeView implements BadgeView {
  async set(tabId: number, color: string): Promise<void> {
    await browser.action.setBadgeBackgroundColor({ tabId, color });
    await browser.action.setBadgeText({ tabId, text: DOT });
  }

  async clear(tabId: number): Promise<void> {
    await browser.action.setBadgeText({ tabId, text: '' });
  }
}
