# Web3 Honeypot

A browser extension (Chrome and Firefox, Manifest V3) that **pretends to be a set
of Web3 wallets** and **records which websites try to reach them**.

Wallet drainers, phishing kits and aggressive trackers probe for an injected
wallet as soon as a page loads. Web3 Honeypot answers those probes with decoy
wallets that hold no keys and can sign nothing. It logs every site that reaches
for a wallet and can warn you in the page. Sites you trust are left alone, so
your real wallet keeps working there.

- **Detection only.** No keys, no seed phrase, no signing. Every signature or
  transaction request is rejected.
- **Local only.** Statistics and settings stay in your browser's extension
  storage. The extension makes no network requests of its own.
- **No runtime dependencies** besides
  [`webextension-polyfill`](https://github.com/mozilla/webextension-polyfill).

## Screenshots

| Per-site activity                                                    | In-page notice (optional)                                            |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![Options page, Activity tab](docs/screenshots/options-activity.png) | ![In-page notice banner](docs/screenshots/notice-banner.png)         |
| **Popup**                                                            | **Settings**                                                         |
| ![Toolbar popup](docs/screenshots/popup.png)                         | ![Options page, Settings tab](docs/screenshots/options-settings.png) |

The sites in the screenshots are fictional `.example` hosts on a local test
server.

## What it emulates

| Wallet                       | Where a site finds it                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| MetaMask                     | `window.ethereum` (`isMetaMask`) and an EIP-6963 announcement (`io.metamask`)                       |
| Trust Wallet                 | `window.ethereum` (`isTrust`, `isTrustWallet`) and an EIP-6963 announcement (`com.trustwallet.app`) |
| Coinbase Wallet              | `window.ethereum` (`isCoinbaseWallet`) and an EIP-6963 announcement (`com.coinbase.wallet`)         |
| Phantom (Solana)             | `window.solana` (`isPhantom`, `connect`) and a Solana Wallet Standard registration                  |
| Keplr (Cosmos)               | `window.keplr`                                                                                      |
| Argent X, Braavos (Starknet) | `window.starknet_argentX`, `window.starknet_braavos`                                                |
| Bybit Wallet, Bitget Wallet  | `window.bybitWallet`, `window.bitkeep` (with its nested `window.bitkeep.ethereum` provider)         |

All EIP-6963 announcements use the extension's own honey-pot icon, not the real
wallets' brand assets.

## How it works

1. On every `http(s)` page whose host is **not** on your whitelist, the extension
   injects the decoy wallets at `document_start`, before the page's own scripts
   run.
2. Each time the page touches a decoy, the access is recorded as a probe.
   Probes include reading a detection flag (`isMetaMask`), calling a method
   (`eth_requestAccounts`, `signMessage`…), or running wallet discovery
   (`eip6963:requestProvider`, the Wallet Standard handshake).
3. Each probe is reduced to a coarse **request kind**: `presence`, `address`,
   `chainId`, `signature`, `transaction` or `other`. Raw call arguments and page
   content are never stored.
4. Statistics are kept **per host**: first and last seen, the number of page
   loads that probed, and how many of those loads triggered each request kind.

Account-discovery methods return a **fake address** that you can configure per
network (an EVM placeholder ships by default). Leave a field empty and the decoy
withholds the address instead. Signing and transactions always fail: with the
standard EIP-1193 "user rejected" error (code 4001) on EVM, and with a plain
error on the other networks.

### Trusted sites (whitelist)

On a whitelisted host the extension **injects nothing and records nothing**, so
your real wallet behaves normally there. Matching is by **exact host name**:
`app.uniswap.org` does not cover `uniswap.org`, and `www.example.com` does not
cover `example.com`. Each frame is judged by its own host, so an embedded iframe
from a host that is not trusted still gets the decoys and is recorded under its
own host.

A curated default list of well-known dApps, exchanges, explorers and bridges is
built in. It lives in [`src/common/default-whitelist.ts`](src/common/default-whitelist.ts)
and is refreshed on every update, so hosts that died or changed hands disappear
from existing installs too. You can add your own hosts from the popup or the
options page; the in-page banner only opens a confirmation in the options page.
Your own hosts can be removed again, the default ones cannot. Local resources are
never monitored: `localhost`, `*.local`, single-label intranet names, loopback
and private IPv4.

### Signals

- **Toolbar dot** for the active tab: green for a trusted site, red for a site
  that probed for the first time, orange for a site that has probed before, and
  no dot for a site that never probed.
- **Popup**: Today / Week / Total counters, plus one-click _Add to whitelist_ for
  the current site once it has probed.
- **Options page**: per-site activity with the request kinds each site triggered
  (`signature` and `transaction` are highlighted), plus all settings: alert
  mode, fake accounts, theme and the whitelist.
- **Notice mode** (off by default): an in-page banner saying
  _"<site> is trying to access a Web3 wallet"_, rendered in a closed Shadow DOM.
  Its _Add to whitelist…_ button never trusts the site by itself. It opens the
  options page, and you confirm there, in extension UI the site cannot reach or
  overlay.

## Using it alongside a real wallet

On sites that are not trusted, the decoys and your real wallet extension both
inject into the page at `document_start`. Which one the page sees depends on load
order. EIP-6963 dApps will also list two "MetaMask" entries. For clean results,
run the honeypot in a **separate browser profile** that has no real wallet
installed. If you use one profile, whitelist every site where you actually use
your wallet.

## Install

Store listings for Chrome and Firefox will be linked here once they are
published. Until then, use a build from
[GitHub Releases](https://github.com/censync/web3-honeypot-extension/releases)
or build from source.

- **Chrome / Chromium (111+):** unzip `web3-honeypot-chrome-<version>.zip`, open
  `chrome://extensions`, enable _Developer mode_, click _Load unpacked_ and
  select the unzipped folder.
- **Firefox (140+):** open `about:debugging#/runtime/this-firefox`, click _Load
  Temporary Add-on…_ and select `web3-honeypot-firefox-<version>.zip`. Temporary
  add-ons are removed when Firefox restarts.

### From source

Requirements: Node.js 20.11 or newer, npm.

```bash
npm ci
npm run build          # dist/dist-chrome and dist/dist-firefox
```

- **Chrome / Chromium (111+):** open `chrome://extensions`, enable _Developer
  mode_, click _Load unpacked_ and select `dist/dist-chrome`.
- **Firefox (140+):** open `about:debugging#/runtime/this-firefox`, click _Load
  Temporary Add-on…_ and select `dist/dist-firefox/manifest.json`.

## Development

```bash
npm run watch:chrome   # or watch:firefox — rebuild on change, inline sourcemaps
npm run run:firefox    # launch Firefox with the extension (web-ext)
npm run run:chrome     # launch Chromium with the extension (web-ext)

npm run typecheck      # tsc --noEmit
npm test               # node:test unit suite
npm run lint           # eslint + prettier --check
npm run lint:ext       # web-ext lint of the Firefox build
npm run check          # all of the above + build
npm run package        # check, then store zips + source archive in web-ext-artifacts/
```

The build is a small esbuild script (`build.ts`, `buildUtils.ts`); there is no
bundler framework. For the architecture, module map and design rules, see
[`CLAUDE.md`](CLAUDE.md). It is written for AI coding agents and works just as
well as a contributor guide.

### Proposing whitelist hosts

The default whitelist favours **precision over coverage**. A wrong entry
silences the honeypot on a site that may be hostile. When you propose a host:

- give the exact host where the dApp's wallet-connect UI is served, including
  `www.` if that is where the site lives;
- link an authoritative source showing the host is official: the project's docs,
  its official X account, its GitHub org, or its DefiLlama listing;
- check that the host is live, does not redirect to another domain and is not
  parked.

## Limitations

- The honeypot can be fingerprinted. A determined site can tell a decoy from a
  real wallet, so treat the results as a lower bound.
- Each frame is counted on its own. A page with same-host iframes that also
  probe counts one visit per frame.
- The configured fake accounts reach the page shortly after injection. A probe
  made in the first moments of a page load sees the built-in defaults.
- Wallet discovery is a DOM event, so its sender cannot be identified. If another
  extension in the same profile fires `eip6963:requestProvider` on every page,
  every site that is not trusted gets a `presence` probe. This is one more
  reason to use a separate profile.
- Only the wallets listed above are emulated.

## Privacy

Web3 Honeypot collects nothing and sends nothing. See [PRIVACY.md](PRIVACY.md).

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE) © 2023–2026 Censync
