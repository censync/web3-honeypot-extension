/**
 * Full-page options UI (vanilla DOM, no framework).
 *
 * Two tabs: Activity (per-host probe statistics with a per-request-kind
 * breakdown + clear) and Settings (alert level, per-namespace fake accounts,
 * theme, and the whitelist). Reads and writes storage
 * through the repositories; after every mutation the view is re-rendered from
 * fresh data, preserving the active tab. The service worker reacts to config
 * changes via `storage.onChanged` (re-registering content scripts, theme).
 */

import { CONFIG } from '../common/config';
import type {
  HoneypotConfig,
  RequestKind,
  Theme,
  WalletNamespace,
} from '../common/config';
import type { ConfigRepository } from '../common/storage/ConfigRepository';
import type {
  StatRecord,
  Stats,
  StatsRepository,
} from '../common/storage/StatsRepository';
import { isAddressForFamily } from '../common/util/address';
import { isHostname } from '../common/util/host';
import { button, el } from '../ui/dom';
import { relativeTime } from '../ui/format';
import { buildWhitelistView } from './whitelistView';

type Tab = 'activity' | 'settings';

/** Short, human-readable labels for the request kinds (UI text, not SSOT data). */
const KIND_LABELS: Record<RequestKind, string> = {
  presence: 'presence',
  address: 'address',
  chainId: 'chainId',
  signature: 'signature',
  transaction: 'transaction',
  other: 'other',
};

/**
 * Per-namespace fake-account fields, in display order (UI text — the namespaces
 * and their address families are the SSOT in `CONFIG`). Each maps to one
 * `config.accounts[namespace]` slot validated against its `addressFamily`.
 */
const ACCOUNT_FIELDS: ReadonlyArray<{
  namespace: WalletNamespace;
  label: string;
  placeholder: string;
}> = [
  { namespace: 'evm', label: 'Ethereum / EVM', placeholder: '0x… (40 hex)' },
  {
    namespace: 'solana',
    label: 'Solana (Phantom)',
    placeholder: 'base58 address',
  },
  { namespace: 'cosmos', label: 'Cosmos (Keplr)', placeholder: 'cosmos1…' },
  { namespace: 'starknet', label: 'Starknet', placeholder: '0x… (felt)' },
  { namespace: 'bybit', label: 'Bybit Wallet', placeholder: '0x… (40 hex)' },
  { namespace: 'bitget', label: 'Bitget Wallet', placeholder: '0x… (40 hex)' },
];

export class OptionsApp {
  private activeTab: Tab = 'activity';
  /** Case-insensitive substring filter for the whitelist list. */
  private whitelistFilter = '';
  /** The custom host whose Remove action is currently revealed (single select). */
  private selectedHost: string | null = null;

  /**
   * @param pendingTrust a host the in-page banner asked to trust (from the URL
   *   fragment, see `common/trustLink.ts`); the user confirms or cancels it here.
   * @param onTrustSettled called once that request is confirmed or cancelled.
   */
  constructor(
    private readonly root: HTMLElement,
    private readonly config: ConfigRepository,
    private readonly stats: StatsRepository,
    private pendingTrust: string | null = null,
    private readonly onTrustSettled: () => void = () => undefined
  ) {}

  async render(): Promise<void> {
    const [config, stats] = await Promise.all([
      this.config.get(),
      this.stats.getAll(),
    ]);
    this.root.replaceChildren(
      el('h1', { className: 'page-title', text: 'Web3 Honeypot' }),
      el('p', {
        className: 'page-subtitle',
        text: 'Detection log and settings. The honeypot is active only on non-trusted, non-local sites.',
      }),
      ...this.renderTrustPrompt(config),
      this.renderTabs(),
      this.activeTab === 'activity'
        ? this.renderActivityTab(stats)
        : this.renderSettingsTab(config)
    );
  }

  /**
   * Confirmation for a banner "Add to whitelist…" request. Shown only for a host
   * that is not trusted yet; the page that asked cannot reach this UI.
   */
  private renderTrustPrompt(config: HoneypotConfig): HTMLElement[] {
    const host = this.pendingTrust;
    if (host === null || config.whitelist.includes(host)) {
      return [];
    }
    const settle = (action?: Promise<unknown>): void => {
      this.pendingTrust = null;
      this.onTrustSettled();
      this.after(action ?? Promise.resolve());
    };
    return [
      el('section', { className: 'trust-prompt' }, [
        el('p', {
          text: `Add ${host} to the whitelist? The honeypot will stop monitoring this site and your real wallet will be visible to it.`,
        }),
        el('div', { className: 'row' }, [
          button(
            'Add to whitelist',
            () => settle(this.config.addToWhitelist(host)),
            'btn btn--small'
          ),
          button('Cancel', () => settle(), 'btn btn--small'),
        ]),
      ]),
    ];
  }

  private renderTabs(): HTMLElement {
    const tabs: { id: Tab; label: string }[] = [
      { id: 'activity', label: 'Activity' },
      { id: 'settings', label: 'Settings' },
    ];
    const bar = el('div', { className: 'tabs' });
    for (const { id, label } of tabs) {
      const cls = id === this.activeTab ? 'tab tab--active' : 'tab';
      bar.append(button(label, () => this.switchTab(id), cls));
    }
    return bar;
  }

  private switchTab(tab: Tab): void {
    if (tab === this.activeTab) {
      return;
    }
    this.activeTab = tab;
    void this.render();
  }

  private renderActivityTab(stats: Stats): HTMLElement {
    return this.section('Activity', this.renderActivity(stats, Date.now()));
  }

  private renderSettingsTab(config: HoneypotConfig): HTMLElement {
    return el('div', {}, [
      this.section('Alerts', this.renderAlerts(config)),
      this.section('Fake accounts', this.renderAccounts(config)),
      this.section('Appearance', this.renderTheme(config)),
      this.section(
        'Whitelist (trusted, yielded)',
        this.renderWhitelist(config)
      ),
    ]);
  }

  /** Re-renders after a mutation; errors are swallowed (UI is best-effort). */
  private after(action: Promise<unknown>): void {
    void action.then(() => this.render()).catch(() => undefined);
  }

  private section(title: string, body: HTMLElement): HTMLElement {
    return el('section', { className: 'section' }, [
      el('h3', { text: title }),
      body,
    ]);
  }

  private renderActivity(stats: Stats, now: number): HTMLElement {
    const hosts = Object.values(stats).sort((a, b) => b.lastSeen - a.lastSeen);
    const panel = el('div');

    panel.append(
      el('div', { className: 'row row--between' }, [
        el('span', {
          text: `${hosts.length} site${hosts.length === 1 ? '' : 's'} probed`,
        }),
        button(
          'Clear',
          () => {
            if (window.confirm('Clear all recorded activity?')) {
              this.after(this.stats.clear());
            }
          },
          'btn btn--small'
        ),
      ])
    );

    if (hosts.length === 0) {
      panel.append(
        el('p', { className: 'empty', text: 'No unauthorized access yet.' })
      );
      return panel;
    }

    const list = el('ul', { className: 'list' });
    for (const record of hosts) {
      list.append(
        el('li', { className: 'site' }, [
          el('div', { className: 'row row--between' }, [
            el('span', {
              className: 'host',
              text: record.host,
              title: record.host,
            }),
            el('span', {
              className: 'meta',
              text: `${record.visits} visit${
                record.visits === 1 ? '' : 's'
              }  ${relativeTime(record.lastSeen, now)}`,
            }),
          ]),
          this.renderKinds(record),
        ])
      );
    }
    panel.append(list);
    return panel;
  }

  /** A row of chips, one per request kind the host actually triggered. */
  private renderKinds(record: StatRecord): HTMLElement {
    const wrap = el('div', { className: 'kinds' });
    for (const kind of CONFIG.classification.kinds) {
      const count = record.kinds[kind];
      if (count > 0) {
        wrap.append(
          el('span', {
            className: `chip chip--${kind}`,
            text: `${KIND_LABELS[kind]} ${count}`,
          })
        );
      }
    }
    return wrap;
  }

  private renderAlerts(config: HoneypotConfig): HTMLElement {
    const levels: {
      value: HoneypotConfig['notificationLevel'];
      label: string;
    }[] = [
      { value: 'silent', label: 'Silent' },
      { value: 'notice', label: 'Notice (in-page banner)' },
    ];
    return this.radioGroup('level', levels, config.notificationLevel, (value) =>
      this.config.setNotificationLevel(value)
    );
  }

  private renderTheme(config: HoneypotConfig): HTMLElement {
    const themes: { value: Theme; label: string }[] = [
      { value: 'system', label: 'System' },
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' },
    ];
    return this.radioGroup('theme', themes, config.theme, (value) =>
      this.config.setTheme(value)
    );
  }

  private renderAccounts(config: HoneypotConfig): HTMLElement {
    const wrap = el('div', { className: 'field' }, [
      el('p', {
        className: 'hint',
        text: 'Address each emulated wallet reports on a non-trusted site. Leave a field empty to withhold that network’s address (the probe is still logged).',
      }),
    ]);
    for (const field of ACCOUNT_FIELDS) {
      wrap.append(this.accountField(field, config.accounts[field.namespace]));
    }
    return wrap;
  }

  private accountField(
    field: (typeof ACCOUNT_FIELDS)[number],
    address: string
  ): HTMLElement {
    const family = CONFIG.addressFamilies[field.namespace];

    const input = el('input', { className: 'input input--mono' });
    input.type = 'text';
    input.value = address;
    input.placeholder = field.placeholder;
    input.spellcheck = false;

    const error = el('div', { className: 'error' });
    input.addEventListener('input', () => {
      error.textContent = '';
      input.classList.remove('input--invalid');
    });

    const save = button(
      'Save',
      () => {
        const value = input.value.trim();
        // An empty value clears the slot (withhold); anything else must match
        // the namespace's address family.
        if (value !== '' && !isAddressForFamily(family, value)) {
          error.textContent = `Enter a valid ${field.label} address or leave it empty.`;
          input.classList.add('input--invalid');
          return;
        }
        this.after(this.config.setAccount(field.namespace, value));
      },
      'btn btn--small'
    );

    return el('div', { className: 'field' }, [
      el('label', { className: 'field-label', text: field.label }),
      el('div', { className: 'row' }, [input, save]),
      error,
    ]);
  }

  private renderWhitelist(config: HoneypotConfig): HTMLElement {
    const wrap = el('div', { className: 'field' });

    const search = el('input', { className: 'input' });
    search.type = 'search';
    search.placeholder = 'Filter hosts…';
    search.spellcheck = false;
    search.value = this.whitelistFilter;

    const listContainer = el('div', { className: 'wl' });
    const renderList = (): void => {
      listContainer.replaceChildren(...this.whitelistBody(config, renderList));
    };

    // Filtering and selecting only rebuild the list (cheap, keeps search focus);
    // add/remove go through `after` for a full, data-fresh re-render.
    search.addEventListener('input', () => {
      this.whitelistFilter = search.value;
      this.selectedHost = null;
      renderList();
    });
    renderList();

    wrap.append(
      el('div', { className: 'field' }, [search]),
      listContainer,
      this.renderWhitelistAdd()
    );
    return wrap;
  }

  /** The list body: custom group then default group, or an empty/no-match note. */
  private whitelistBody(config: HoneypotConfig, rerender: () => void): Node[] {
    if (config.whitelist.length === 0) {
      return [el('p', { className: 'empty', text: 'No trusted sites.' })];
    }
    const view = buildWhitelistView(
      config.whitelist,
      config.customWhitelist,
      this.whitelistFilter
    );
    if (view.custom.length === 0 && view.default.length === 0) {
      return [el('p', { className: 'empty', text: 'No matching hosts.' })];
    }
    const groups: Node[] = [];
    if (view.custom.length > 0) {
      groups.push(this.whitelistGroup('Custom', view.custom, true, rerender));
    }
    if (view.default.length > 0) {
      groups.push(
        this.whitelistGroup('Default', view.default, false, rerender)
      );
    }
    return groups;
  }

  private whitelistGroup(
    title: string,
    hosts: readonly string[],
    removable: boolean,
    rerender: () => void
  ): HTMLElement {
    const list = el('ul', { className: 'list' });
    for (const host of hosts) {
      list.append(this.whitelistRow(host, removable, rerender));
    }
    return el('div', { className: 'wl-group' }, [
      el('div', {
        className: 'wl-group-title',
        text: `${title} (${hosts.length})`,
      }),
      list,
    ]);
  }

  /**
   * One host row. Default rows are static (protected). Custom rows are clickable:
   * a click toggles selection and reveals an inline Remove action.
   */
  private whitelistRow(
    host: string,
    removable: boolean,
    rerender: () => void
  ): HTMLElement {
    const tag = el('span', {
      className: removable ? 'tag tag--custom' : 'tag tag--default',
      text: removable ? 'custom' : 'default',
    });
    const selected = removable && this.selectedHost === host;
    const classes = ['wl-item'];
    if (removable) {
      classes.push('wl-item--custom');
    }
    if (selected) {
      classes.push('wl-item--selected');
    }

    const item = el('li', { className: classes.join(' ') }, [
      el('div', { className: 'row row--between' }, [
        el('span', { className: 'host', text: host, title: host }),
        tag,
      ]),
    ]);

    if (!removable) {
      return item;
    }

    item.addEventListener('click', (event) => {
      // A click on the Remove button must not also toggle the row selection.
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('.wl-remove')
      ) {
        return;
      }
      this.selectedHost = this.selectedHost === host ? null : host;
      rerender();
    });

    if (selected) {
      const remove = button(
        'Remove',
        () => {
          this.selectedHost = null;
          this.after(this.config.removeFromWhitelist(host));
        },
        'btn btn--small wl-remove'
      );
      item.append(el('div', { className: 'wl-actions' }, [remove]));
    }
    return item;
  }

  private renderWhitelistAdd(): HTMLElement {
    const input = el('input', { className: 'input input--mono' });
    input.type = 'text';
    input.placeholder = 'example.com';
    input.spellcheck = false;

    const error = el('div', { className: 'error' });
    input.addEventListener('input', () => {
      error.textContent = '';
      input.classList.remove('input--invalid');
    });

    const add = button(
      'Add',
      () => {
        const value = input.value.trim().toLowerCase();
        if (!isHostname(value)) {
          error.textContent = 'Enter a valid host, e.g. app.uniswap.org';
          input.classList.add('input--invalid');
          return;
        }
        this.after(this.config.addToWhitelist(value));
      },
      'btn btn--small'
    );

    return el('div', { className: 'field' }, [
      el('div', { className: 'row' }, [input, add]),
      error,
    ]);
  }

  /** A labelled radio group bound to a setter; re-renders after each change. */
  private radioGroup<T extends string>(
    name: string,
    options: { value: T; label: string }[],
    current: T,
    onChange: (value: T) => Promise<unknown>
  ): HTMLElement {
    const wrap = el('div', { className: 'radios' });
    for (const { value, label } of options) {
      const input = el('input');
      input.type = 'radio';
      input.name = name;
      input.id = `${name}-${value}`;
      input.checked = current === value;
      input.addEventListener('change', () => this.after(onChange(value)));
      const labelEl = el('label', { text: label });
      labelEl.htmlFor = input.id;
      wrap.append(el('div', { className: 'radio' }, [input, labelEl]));
    }
    return wrap;
  }
}
