# CLAUDE.md

Guidance for working in this repository. Keep this file accurate: update it when
architecture, commands, or conventions change.

## What this project is

A **Web3 wallet honeypot** browser extension (Manifest V3, Chrome + Firefox).

It does **not** hold keys or sign anything real. It **emulates the presence of many
web3 wallets** in the page (`window.ethereum`, `window.keplr`, `window.starknet_*`,
etc.) so visiting dApps believe a wallet is installed, then **logs every attempt by a
non-whitelisted site to reach the fake wallet** and **keeps per-host visit statistics**
(one visit per page load — domain granularity, not per call).

Agreed behaviour (locked design):

- **Whitelist = full yield.** On a trusted (whitelisted) host the extension injects
  nothing, so the user's real wallet works and nothing is logged. The honeypot is
  active only on non-whitelisted, non-local hosts. A curated default whitelist of
  canonical web3 hosts (`common/default-whitelist.ts`) is owned by the extension: every
  install/update re-derives `config.whitelist = DEFAULT_WHITELIST ∪ customWhitelist`, so a
  dropped default (dead / hijacked domain) leaves existing installs too. Host origin is
  tracked explicitly: `config.whitelist` is the effective trusted set (the matching index)
  and `config.customWhitelist` is the user-added subset — **default** hosts are protected
  (not removable via UI), only **custom** hosts are. Matching is exact-host (subdomains
  are distinct; `www.x.com` ≠ `x.com`, so list the host users actually land on).
- **Local resources are out of scope.** `localhost`, single-label hosts, `*.local`,
  loopback and private IPv4 (`isLocalHost` in `common/util/host.ts`) are never
  injected on nor recorded. `RegistrationManager` excludes the patterns it can
  express; `ProbeCollector` is the authoritative gate for the rest.
- **Detection-only depth.** It announces wallet presence and detects access; real RPC
  calls are no-op/rejected. The only data a provider hands back is a cosmetic fake
  **account address** on the wallet's documented account-discovery methods — held per
  namespace in `config.accounts` (`Record<WalletNamespace, string>`); an empty slot is
  withheld (the method rejects). Signing and transactions always reject (no key). EVM
  ships a placeholder address; the other namespaces are empty until the user sets one.
  Statistics are kept per DOMAIN (one visit per page load), not per call — but each visit
  is now _typed_: the bridge classifies every probe into a coarse `RequestKind` (presence
  / address / chainId / signature / transaction / other) and the per-host record keeps a
  `kinds` breakdown (each kind counted at most once per load). Raw call arguments and page
  content are never persisted. Wallet **discovery** is a probe too: an
  `eip6963:requestProvider` event and the Solana Wallet Standard registration handshake are
  reported as `presence`.
- **Impersonates known wallets.** EVM identities (MetaMask `io.metamask`, Trust
  `com.trustwallet.app`, Coinbase `com.coinbase.wallet`) announced via EIP-6963 plus
  legacy `window.*` flags; non-EVM namespaces for Keplr (`cosmos`), ArgentX/Braavos
  (`starknet`), Bybit, Bitget, and Phantom (`solana`, `window.solana` with `isPhantom` +
  `connect`, plus a Solana **Wallet Standard** registration so modern adapters discover it).
  Each namespace maps to an `AddressFamily` (`CONFIG.addressFamilies`:
  evm/bybit/bitget → `evm`, cosmos, starknet, solana) that drives both fake-address
  validation and the shape of the account a provider returns.
- **Exact-host matching** (hostname only, no scheme/port; subdomains are distinct).
- **Toolbar status dot:** a per-tab colored `action` badge reflects the active tab's host
  (in both modes): green = whitelisted (trusted); red = a non-trusted host that has probed
  exactly once (first visit); orange = a non-trusted host that has probed more than once;
  nothing for a clean / local / no-host tab. The color is derived from the whitelist plus
  the persisted per-host visit count (`TabIndicator`), so it survives a worker restart and
  re-derives on whitelist changes. Only probes from the tab's own (top-level) host repaint
  it — a third-party iframe probing is recorded for its host but never recolors the tab.
- **Alerts (in-page):** no system notifications. `notificationLevel` `silent` (default) =
  no banner (the dot and statistics still work); `notice` = an in-page banner is injected
  once per page load when a non-whitelisted site reaches for a wallet ("<host> is trying to
  access a Web3 wallet" + Add-to-whitelist + dismiss), rendered in a closed Shadow DOM by
  the bridge. Its "Add to whitelist…" never whitelists by itself (the page controls the
  DOM around the banner and can click-jack it): it sends `{ type: 'trust-request' }`, the
  worker (`TrustRequestHandler`) opens the options page with `#trust=<sender-tab host>`
  (`common/trustLink.ts`), and the user confirms there. The popup shows Today/Week/Total; the options page shows per-host details.
- **Themes:** `config.theme` is `system` (default) / `light` / `dark`; applied as
  `data-theme` on the page root with CSS custom properties (`css/app.css`). `system`
  follows `prefers-color-scheme`.
- **No telemetry / no network.** The extension collects and transmits nothing (Firefox
  manifest declares `data_collection_permissions: none`). The earlier telemetry scaffold
  was removed for 1.0 by operator decision — do not reintroduce it without asking.

## Commands

```bash
npm install              # uses package-lock.json

npm run build            # build both targets -> dist/dist-chrome, dist/dist-firefox
npm run build:firefox    # firefox only
npm run build:chrome     # chrome only

npm run watch:chrome     # rebuild on change (--watch --dev); also watch:firefox
npm run run:firefox      # web-ext run -s dist/dist-firefox
npm run run:chrome       # web-ext run -s dist/dist-chrome -t chromium

npm run typecheck        # tsc --noEmit
npm run test             # node:test unit suite via ts-node (tests/index.ts)
npm run lint             # eslint --max-warnings=0 . && prettier --check .
npm run lint:fix         # eslint --fix . && prettier --write .
npm run lint:ext         # web-ext lint of dist/dist-firefox, warnings are errors
npm run format           # prettier --write .
npm run check            # typecheck + lint + test + build + lint:ext
npm run package          # build + store zips + `git archive` source zip (clean tree only)
```

Build flags (via `build.ts`): `--firefox`, `--chrome`, `--watch`, `--dev`
(`--dev` = inline sourcemaps + `NODE_ENV=development`).

Tooling: TypeScript 5.9 (strict), ESLint 9 flat config (`eslint.config.mjs`,
typescript-eslint `recommendedTypeChecked`), Prettier 3 (`trailingComma: es5`),
esbuild 0.28 (context API), web-ext 10. Node ≥ 20.

## Build system

Custom esbuild build, no webpack/vite. `build.ts` registers entry points + static
assets; `buildUtils.ts` (`Builder`) cleans the per-browser output dir, bundles each
entry with esbuild, copies static assets, and writes the manifest per target. Output:
`dist/dist-<browser>/`, preserving the `src/...` path layout (so manifest paths keep
the `src/` prefix). `scripts/package.ts` turns the builds into store zips + a
`git archive` source zip (AMO requires source because the code is bundled).

Manifest per target: Chrome uses `manifest.json` as-is (MV3 `background.service_worker`,
`minimum_chrome_version: 111`); Firefox shallow-merges `firefox.json` over it, replacing
`background` with an event-page `background.scripts` and adding
`browser_specific_settings` (gecko id, `strict_min_version: 140.0`,
`data_collection_permissions: none`; `gecko_android` 142.0). The build fails if
`manifest.json`'s version differs from `package.json`'s. Permissions are minimal:
`storage`, `scripting`, host access to `http://*/*` + `https://*/*`.

## Architecture

Source is `src/`. The honeypot core, the compact popup, the full options page, the
in-page notice, and themes are all in place.

- **`common/config.ts`** — the single source of truth (`CONFIG`): storage layout, defaults
  (incl. `theme` and the per-namespace `accounts` map), the emulated-wallet registry, the
  `addressFamilies` map (`WalletNamespace → AddressFamily`), the EVM provider facts (chain
  id, net version), the stats caps (2000 hosts LRU; `retentionDays` of daily event
  buckets), the request-kind `classification` (the `RequestKind` taxonomy + the method→kind
  table), the toolbar `indicator` dot colors
  (trusted/firstProbe/repeatProbe). Every other module imports limits/keys/data from here,
  never literals.
- **`common/util/host.ts`** — `extractHost` (exact host), `hostMatchPattern` (`*://host/*`)
  for content-script `excludeMatches`, `isLocalHost` (local/non-routable classification),
  and `isHostname` (free-text whitelist-input validation).
- **`common/messaging/messages.ts`** — `ProbeEvent` contract (page → bridge) and the typed
  `ProbeRuntimeMessage` (`{ type, kind, firstThisLoad }`, bridge → worker) plus type guards
  that validate untrusted `postMessage` / runtime payloads. `classifyProbe.ts` is the pure
  `ProbeEvent → RequestKind` classifier (detection ⇒ presence; invoked method via the
  `CONFIG.classification.methodKinds` table — looked up through a `Map`, because the method
  name is page-controlled and an object lookup would hit `Object.prototype`; unknown ⇒
  other) + `isRequestKind`.
- **`common/storage/`** — `StorageService` (typed `browser.storage.local` wrapper behind
  the `KeyValueStorage` interface), `ConfigRepository` (notification level / whitelist /
  per-namespace fake accounts via `setAccount(namespace, address)` / `theme`, merged over
  `CONFIG.defaults` — `accounts` per namespace, so a newly added namespace always has a
  slot; whitelist hosts are
  lower-cased on add and tagged custom — `addToWhitelist` records the host in
  `customWhitelist`, `removeFromWhitelist` removes only custom hosts so seeded defaults are
  protected at the data layer), `StatsRepository` (per-host
  `{ host, firstSeen, lastSeen, visits, kinds }` records under an LRU index — `visits` =
  page loads, one per load; `kinds` = per-`RequestKind` counts, each once per load — pure
  `foldProbe` aggregation, serialized writes; also maintains the global event summary and
  exposes `getSummary` / single-host `get`), and
  `statsSummary.ts` (pure Today/Week/Total visit aggregation: `bumpSummary` with windowed
  pruning, `summarize`).
- **`common/util/uuid.ts`** — `uuidv4` via `crypto.getRandomValues` (works in insecure
  page contexts, unlike `crypto.randomUUID`); used for EIP-6963 ids.
- **`common/util/AsyncQueue.ts`** — serializes async ops (used by `StatsRepository` so
  concurrent visits can't interleave a read-modify-write).
- **`page/`** — MAIN-world bundle injected at `document_start`: `EvmProvider`
  (detection-only EIP-1193 + a Proxy that logs wallet detection flags; reads its account
  from `config.accounts[accountKey]`), per-namespace proxies for non-EVM wallets
  (`NamespaceProxy` + `namespaceAccounts.ts`, which resolve the configured fake address on
  each family's documented account methods — Keplr `getKey`→`bech32Address`, Starknet
  `enable`/`request`→`[felt]`, Solana `connect`→`{ publicKey }`, Bybit/Bitget
  `enable`/`request(eth_*Accounts)`→`[addr]` — and reject everything else; a wallet's
  `evmProviderMember` — Bitget's `window.bitkeep.ethereum` — is served as a nested
  detection-only EVM provider using that namespace's account), EIP-6963
  announce (`eip6963.ts`; a `requestProvider` event is reported as a presence probe), a
  Solana Wallet Standard registration (`solanaWalletStandard.ts` — a detection-only
  `standard:connect` returns the configured account; `publicKey` bytes via the
  dependency-free `common/util/base58.ts`; signing rejects; the app's registration
  handshake is reported as a presence probe, a malformed `app-ready` payload is ignored),
  and a `window.postMessage` reporter. Discovery helpers take an `EventTarget` (default
  `window`) so they are unit-testable. No extension-API access.
- **`content/bridge.ts`** — ISOLATED-world content script: validates probe envelopes,
  classifies each into a `RequestKind`, and reports `{ type: 'probe', kind, firstThisLoad }`
  to the worker **once per (page load × kind)** (so a domain still counts as one visit per
  load, but each request kind is reported once). `firstThisLoad` flags the load's first
  probe (the worker bumps `visits` + the summary there). In `notice` mode it shows the
  in-page banner once (`NoticeBanner`, top frame only). Also delivers the configured
  per-namespace fake accounts (`config.accounts`) to the MAIN world.
- **`content/NoticeBanner.ts`** — the `notice` banner, rendered in a closed Shadow DOM
  (isolated from page styles, no innerHTML) with an "Add to whitelist…" action (asks the
  worker for an options-page confirmation; `isTrusted` clicks only) and a dismiss. The
  bridge does nothing on local hosts (`isLocalHost` — also gated in the MAIN bundle) and
  holds probes from a prerendered document until it is activated.
- **`background/TrustRequestHandler.ts`** — turns a banner trust request into an
  options-page tab (`#trust=<host>`, host from the sender tab, never from the page); the
  options page shows an Add/Cancel confirmation.
- **`background/index.ts`** — background entry (service worker / event page). Registers
  all listeners synchronously at top level: install/update reconciliation, content-script
  (re)registration, visit collection, the per-tab status dot (`tabs.onUpdated` repaint on
  status/URL changes + repaint-all-tabs on startup / whitelist change), and
  re-registration when — and only when — the whitelist changes.
- **`background/InstallService.ts`** — runs on every `onInstalled` (install AND update; no
  version migrations — there is a single current data shape). The pure
  `InstallService.reconcile` rebuilds the config from known fields only: whitelist =
  `DEFAULT_WHITELIST ∪ customWhitelist` (a custom host that became a default is folded
  into the defaults), accounts merged per namespace, user choices kept, retired fields
  dropped. The curated list (`common/default-whitelist.ts`) is kept out of `config.ts`
  so its hundreds of hosts never reach the page bundle.
- **`background/RegistrationManager.ts`** — dynamically (un)registers the MAIN provider
  and ISOLATED bridge via `scripting.registerContentScripts`. Matches `http(s)` only;
  `excludeMatches` is the whitelist plus the expressible local patterns
  (`localhost`, `*.localhost`, `*.local`, `127.0.0.1`).
- **`background/ProbeCollector.ts`** — records one typed probe (per-host `kinds` + `visits`;
  the summary bumps only on `firstThisLoad`), deriving the host from the message sender, not
  the untrusted page; then notifies the `TabIndicator` (sender tab + new `visits`) only if
  the probing frame's host equals the tab's top-level host. Drops visits from local hosts
  (`isLocalHost`) — the authoritative local gate.
- **`background/TabIndicator.ts`** — paints the per-tab toolbar status dot
  (green/red/orange/none) from the whitelist + persisted `visits` count; `ActionBadgeView`
  renders it as a colored `action` badge per `tabId`.
- **`ui/`** — shared, framework-free UI layer used by both pages and the notice banner:
  `dom` (safe `el`/`button`, text via `textContent` only), `format` (relative time), and
  `theme` (`applyTheme` sets `data-theme`; `bindTheme` applies the stored theme and
  re-applies it live on config change).
- **`popup/`** — the compact popup (`PopupApp`): Today/Week/Total event counters (from
  the summary), one primary "Add to whitelist" action whose state is decided by the pure
  `addToWhitelistKind` (actionable only for a real, non-local, not-yet-trusted, already-
  probed host), and a gear that opens the options page. No extension-API access (the gear
  is an injected callback).
- **`options/`** — the full-page options UI (`OptionsApp`, `options_ui` open-in-tab), split
  into two tabs (active tab preserved across re-renders): **Activity** (per-host stats +
  clear, each host showing a chip row of the `RequestKind`s it triggered — signature /
  transaction accented as high-risk) and **Settings** — alert level, the per-namespace fake
  accounts (one field per `WalletNamespace`, each validated against its `AddressFamily`;
  empty clears/withholds the slot), theme (system/light/dark), and
  whitelist. The whitelist is a filterable list (a search box, custom hosts grouped first
  then defaults, each tagged `custom` / `default`) with click-to-reveal Remove on custom
  rows only (defaults protected); the pure `whitelistView.ts` builds the grouped/filtered
  view model and `renderWhitelist` rebuilds the list locally on filter/selection (full
  re-render only on add/remove). The fake accounts reach the MAIN provider via the config
  channel (the bridge reads `config.accounts` and posts the whole map to the page; applies
  on next load).
- **`common/util/address.ts`** — per-`AddressFamily` validators (`isEvmAddress`,
  `isStarknetAddress`, `isSolanaAddress`, `isCosmosAddress`) plus the `isAddressForFamily`
  dispatcher; format-level only (no checksum), dependency-free.

All honeypot phases are implemented and released as **v1.0.0** (open source).

### Honeypot data flow

The service worker registers two `http(s)` content scripts via
`scripting.registerContentScripts` with `excludeMatches` built from the whitelist plus the
expressible local patterns → on a non-whitelisted, non-local host the MAIN-world provider
is injected at `document_start` and an ISOLATED-world bridge relays probes; a whitelisted
(or local) host gets neither script (full yield). The provider posts `ProbeEvent`s via
`window.postMessage`; the bridge classifies each into a `RequestKind` and reports
`{ type: 'probe', kind, firstThisLoad }` to the worker once per (page load × kind) — the
worker derives the host from the sender, drops local hosts, bumps that kind's counter, and
on `firstThisLoad` bumps the per-host `visits` + the Today/Week/Total summary and repaints
the sender tab's status dot red/orange — and, in `notice` mode, shows the in-page banner
once. Independently, `tabs.onUpdated` (status/URL changes) re-derives the dot: green on
trusted tabs, the host's persisted red/orange if it probed before, otherwise cleared.

## Conventions (operator rules — follow strictly)

- **No external runtime dependencies.** Only `webextension-polyfill` is an accepted
  runtime import (the sole `dependencies` entry); use platform APIs (`crypto`, `Proxy`,
  `fetch`, `URL`) otherwise. Build/test tooling (`esbuild`, `ts-node`, `chokidar`,
  `web-ext`) lives in `devDependencies`.
- **Clean OOP, no hacks.** No silent fallbacks or bypasses; prefer explicit classes and
  typed interfaces.
- **Single source of truth.** Drive config/limits/registry from `common/config.ts`
  (`CONFIG`); no scattered literals.
- **TypeScript strict.** Keep `npm run typecheck`, `npm run lint`, and `npm run test`
  green before finishing.
- **Language:** code, comments, docs, commit messages, and PRs in **English**; chat
  with the operator in Russian.
- **Commits:** do **not** add co-authorship/attribution trailers (no `Co-Authored-By`,
  no "Generated with" lines). Work in phases — one phase per commit, preceded by an
  independent audit/review. Public repo: `github.com/censync/web3-honeypot-extension`
  (`main`); history starts at the `v1.0.0` init commit. Keep `CHANGELOG.md` and the
  `package.json` + `manifest.json` versions in step on every release.
- **Default whitelist:** precision over coverage. Before adding a host, verify it is the
  official, live, exact host users land on (no cross-domain redirect, not parked) with an
  authoritative source; drop dead / redirected-away / dangling-CNAME hosts.
- **When uncertain, ask the operator — do not invent** behaviour, addresses, chain
  data, or protocol shapes.
- After implementing, **run tests, then self-review** the diff.

## Release status

- **v1.0.0 (2026-12-14)** — first public release (see `CHANGELOG.md`): decoy wallets
  (EVM ×3 via `window.ethereum` + EIP-6963, Solana incl. Wallet Standard, Cosmos,
  Starknet ×2, Bybit, Bitget), typed per-domain statistics, discovery probes, toolbar dot,
  `notice` banner, compact popup + tabbed options page, themes, and a curated default
  whitelist re-derived on every update. Telemetry was removed.
- Store submission kit (texts, permission justifications, reviewer notes):
  `docs/store-listing.md`. Privacy policy: `PRIVACY.md`.
