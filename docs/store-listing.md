# Store listing kit — v1.0.0

Copy-ready texts and answers for the Chrome Web Store and addons.mozilla.org (AMO).
Build the upload files with `npm run package` from a clean, committed tree:

| File                                                | Upload to                                        |
| --------------------------------------------------- | ------------------------------------------------ |
| `web-ext-artifacts/web3-honeypot-chrome-1.0.0.zip`  | Chrome Web Store                                 |
| `web-ext-artifacts/web3-honeypot-firefox-1.0.0.zip` | AMO (add-on file)                                |
| `web-ext-artifacts/web3-honeypot-source-1.0.0.zip`  | AMO (source code, required: the code is bundled) |

## Shared texts

**Name:** Web3 Honeypot

**Short description (≤132 chars):**
Emulates Web3 wallets to detect and log websites that try to reach them. Trusted sites are left alone.

**Detailed description:**

> Web3 Honeypot shows you which websites reach for your crypto wallet.
>
> Wallet drainers, phishing kits and trackers probe for an injected wallet as soon
> as a page loads. This extension answers those probes with decoy wallets that
> hold no keys and can sign nothing. It records every site that reaches for them
> and can warn you in the page. Sites you trust are left alone, so your real
> wallet keeps working there.
>
> • Decoys for MetaMask, Trust Wallet, Coinbase Wallet, Phantom, Keplr, Argent X,
> Braavos, Bybit Wallet and Bitget Wallet (`window.ethereum`, EIP-6963, Solana
> Wallet Standard and more).
> • Detection only: no keys, no seed phrase. Every signature and transaction
> request is rejected.
> • Per-site activity log showing what each site tried: detecting a wallet,
> reading your address or chain, asking for a signature or a transaction.
> • Toolbar dot for the current site: green = trusted, red = first probe,
> orange = repeat prober.
> • Optional in-page warning banner.
> • Curated default whitelist of well-known dApps, exchanges and explorers, plus
> your own trusted sites.
> • Private by design: everything stays in your browser. No accounts, no
> analytics, no network requests.
>
> Tip: for the cleanest results, use it in a browser profile that has no real
> wallet installed.
>
> Open source (Apache-2.0): https://github.com/censync/web3-honeypot-extension

**Homepage:** https://github.com/censync/web3-honeypot-extension
**Support:** https://github.com/censync/web3-honeypot-extension/issues
**Privacy policy URL:** https://github.com/censync/web3-honeypot-extension/blob/main/PRIVACY.md

## Chrome Web Store

**Category:** Privacy & Security

**Single purpose:**
Detect and log websites that try to access a Web3 (crypto) wallet, by presenting
decoy wallets on sites the user has not marked as trusted.

**Permission justifications:**

- `scripting`: registers the decoy-wallet script (MAIN world) and a
  content-script bridge (ISOLATED world) with `scripting.registerContentScripts`,
  excluding the user's trusted sites. Without it the extension cannot detect
  anything.
- `storage`: stores the user's settings (trusted sites, alert mode, fake
  addresses, theme) and local per-site detection statistics.
- Host permissions (`http://*/*`, `https://*/*`): any website may probe for a
  wallet, so the decoys must be injectable everywhere except trusted sites. Host
  access is also used to read the active tab's host name for the toolbar status
  dot and the popup.

**Remote code:** No. All code ships in the package; nothing is fetched or
evaluated at runtime.

**Data usage:** the extension does not collect or transmit user data. Leave every
data category unchecked, then certify the three disclosures: no sale, no use
unrelated to the single purpose, no use for creditworthiness.

**Assets** (in `docs/screenshots/`):

- Screenshots, 1280×800: `options-activity.png`, `notice-banner.png`,
  `popup.png`, `options-settings.png`.
- Small promo tile, 440×280: `promo-tile-440x280.png`.
- Icon, 128×128: `icons/icon-128.png`.

## addons.mozilla.org

**Categories:** Privacy & Security

**Summary (≤250 chars):**
Emulates Web3 wallets (MetaMask, Phantom, Keplr…) to detect and log websites that
try to reach them. Detection only: no keys, nothing is signed, nothing leaves
your browser. Trusted sites are left alone.

**Data collection (manifest):** `data_collection_permissions.required = ["none"]`.

**Source code:** required, because the scripts are bundled with esbuild. Upload
`web3-honeypot-source-1.0.0.zip`.

**Notes to reviewer:**

> Build: Node.js 20.11+, npm 10+. Run `npm ci && npm run build:firefox`. The output
> in `dist/dist-firefox/` matches the uploaded package. No minification;
> esbuild bundles the TypeScript sources in `src/`. The only runtime dependency
> is `webextension-polyfill`.
>
> Why the add-on announces itself as MetaMask, Trust Wallet, Coinbase Wallet and
> Phantom: it is a security honeypot. The decoys exist so that wallet-probing
> websites (drainers, phishing kits) reveal themselves. They hold no keys,
> reject all signing and transaction requests, and use the add-on's own
> honey-pot icon rather than the real wallets' brand assets. On user-trusted
> sites nothing is injected. The add-on makes no network requests.
