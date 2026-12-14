/**
 * Persists and mutates the user-editable {@link HoneypotConfig}.
 *
 * Reads always merge stored values over {@link Config.defaults}, so a missing or
 * partially-written config degrades to defaults without ad-hoc fallbacks.
 */

import { CONFIG } from '../config';
import type {
  HoneypotConfig,
  NotificationLevel,
  Theme,
  WalletNamespace,
} from '../config';
import type { KeyValueStorage } from './StorageService';

/** Read interface over the configuration (ConfigRepository satisfies it). */
export interface ConfigSource {
  get(): Promise<HoneypotConfig>;
}

export class ConfigRepository {
  constructor(private readonly storage: KeyValueStorage) {}

  async get(): Promise<HoneypotConfig> {
    const stored = await this.storage.get<Partial<HoneypotConfig>>(
      CONFIG.storageKeys.local.config
    );
    // `accounts` is merged per namespace so a namespace added after the config
    // was stored still gets its (empty) slot — the MAIN-world provider rejects a
    // config envelope with a missing namespace.
    return {
      ...CONFIG.defaults,
      ...(stored ?? {}),
      accounts: { ...CONFIG.defaults.accounts, ...(stored?.accounts ?? {}) },
    };
  }

  async setNotificationLevel(
    level: NotificationLevel
  ): Promise<HoneypotConfig> {
    return this.update({ notificationLevel: level });
  }

  /** Sets the fake account for one namespace, leaving the others untouched. */
  async setAccount(
    namespace: WalletNamespace,
    address: string
  ): Promise<HoneypotConfig> {
    const config = await this.get();
    return this.update({
      accounts: { ...config.accounts, [namespace]: address },
    });
  }

  async setTheme(theme: Theme): Promise<HoneypotConfig> {
    return this.update({ theme });
  }

  /**
   * Adds a trusted host as a CUSTOM entry. The host is normalized to lower case
   * because matching is exact and probe hosts arrive lower-cased from the sender:
   * a mixed-case entry would silently never match, leaving the honeypot active on
   * a "trusted" site. A host already trusted (default or custom) is a no-op, so a
   * seeded default is never re-tagged as custom.
   */
  async addToWhitelist(host: string): Promise<HoneypotConfig> {
    const normalized = host.trim().toLowerCase();
    const config = await this.get();
    if (config.whitelist.includes(normalized)) {
      return config;
    }
    return this.update({
      whitelist: [...config.whitelist, normalized],
      customWhitelist: [...config.customWhitelist, normalized],
    });
  }

  /**
   * Removes a CUSTOM host. Seeded defaults are protected: a host that is not in
   * `customWhitelist` is left untouched (the UI never offers to remove one, and
   * this is the authoritative guard).
   */
  async removeFromWhitelist(host: string): Promise<HoneypotConfig> {
    const config = await this.get();
    if (!config.customWhitelist.includes(host)) {
      return config;
    }
    return this.update({
      whitelist: config.whitelist.filter((entry) => entry !== host),
      customWhitelist: config.customWhitelist.filter((entry) => entry !== host),
    });
  }

  private async update(
    patch: Partial<HoneypotConfig>
  ): Promise<HoneypotConfig> {
    const next: HoneypotConfig = { ...(await this.get()), ...patch };
    await this.storage.set(CONFIG.storageKeys.local.config, next);
    return next;
  }
}
