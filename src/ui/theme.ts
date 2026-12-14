/**
 * Theme application for the extension pages (popup and options).
 *
 * The chosen theme is reflected as a `data-theme` attribute on the root element;
 * all colors are CSS custom properties keyed off it (see `css/app.css`), so the
 * JS only has to set one attribute. `system` defers to the OS via a
 * `prefers-color-scheme` media query in CSS.
 */

import browser from 'webextension-polyfill';

import { CONFIG } from '../common/config';
import type { Theme } from '../common/config';
import type { ConfigSource } from '../common/storage/ConfigRepository';

/** Reflects the theme onto the document root; CSS variables do the rest. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

/**
 * Applies the stored theme now and re-applies it whenever the config changes, so
 * a theme switch on the options page is reflected live in any open page.
 */
export function bindTheme(config: ConfigSource): void {
  const sync = (): void => {
    void config
      .get()
      .then((current) => applyTheme(current.theme))
      .catch(() => undefined);
  };
  sync();
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && CONFIG.storageKeys.local.config in changes) {
      sync();
    }
  });
}
