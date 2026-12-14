/**
 * Reconciles the persisted configuration on install and on every update.
 *
 * There is a single, current data shape (no version migrations). The effective
 * whitelist is always `DEFAULT_WHITELIST ∪ customWhitelist`: the curated defaults
 * are protected (the UI cannot remove them) and owned by the extension, so each
 * install/update re-derives them from the shipped list — a default that was
 * dropped (e.g. a dead or hijacked domain) disappears from existing installs too,
 * and newly curated hosts arrive. Everything the user chose — their custom hosts,
 * alert level, fake accounts and theme — is preserved.
 */

import { CONFIG } from '../common/config';
import type { HoneypotConfig } from '../common/config';
import { DEFAULT_WHITELIST } from '../common/default-whitelist';
import type { KeyValueStorage } from '../common/storage/StorageService';

/** Storage keys of retired features (pre-1.0 telemetry instance id). */
const RETIRED_KEYS: readonly string[] = ['instance_id'];

export class InstallService {
  constructor(
    private readonly local: KeyValueStorage,
    private readonly defaults: readonly string[] = DEFAULT_WHITELIST
  ) {}

  async actualize(): Promise<void> {
    const stored = await this.local.get<Partial<HoneypotConfig>>(
      CONFIG.storageKeys.local.config
    );
    await this.local.set(
      CONFIG.storageKeys.local.config,
      InstallService.reconcile(stored, this.defaults)
    );
    await Promise.all(RETIRED_KEYS.map((key) => this.local.remove(key)));
  }

  /**
   * Builds the current config from a stored (possibly absent, partial or older)
   * one. Pure. Only known fields are carried over, so retired settings are
   * dropped; a custom host that has since become a default is folded into the
   * (protected) defaults.
   */
  static reconcile(
    stored: Partial<HoneypotConfig> | undefined,
    defaults: readonly string[]
  ): HoneypotConfig {
    const base: HoneypotConfig = { ...CONFIG.defaults, ...(stored ?? {}) };
    const defaultHosts = new Set(defaults);
    const customWhitelist = [...new Set(base.customWhitelist)].filter(
      (host) => !defaultHosts.has(host)
    );
    return {
      notificationLevel: base.notificationLevel,
      whitelist: [...defaultHosts, ...customWhitelist],
      customWhitelist,
      accounts: { ...CONFIG.defaults.accounts, ...base.accounts },
      theme: base.theme,
    };
  }
}
