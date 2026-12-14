# Privacy Policy — Web3 Honeypot

_Last updated: 2026-12-14_

Web3 Honeypot does **not collect, transmit, sell or share any data**. It makes no
network requests of its own and has no server.

## What is stored, and where

Everything below is kept only in your browser's local extension storage
(`storage.local`). It never leaves your device and is removed when you uninstall
the extension.

- **Settings:** alert mode, theme, the fake account addresses you configure, and
  your trusted-site whitelist.
- **Per-site statistics** for sites that tried to reach an emulated wallet: the
  host name (for example `example.com`), first and last time seen, the number of
  page loads that probed, and a count per request kind (`presence`, `address`,
  `chainId`, `signature`, `transaction`, `other`). At most 2,000 sites are kept;
  the least recently seen are dropped first.
- **Daily counters** behind the popup's Today / Week / Total numbers (8 days kept).

Page content, full URLs, paths, query strings, call arguments, and anything you
type are **never** recorded. You can clear the statistics at any time from the
options page.

## Permissions

| Permission                     | Why                                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `scripting`                    | Registers the decoy wallets and the content-script bridge on pages that are not trusted.                                                  |
| `storage`                      | Keeps the settings and statistics described above.                                                                                        |
| Host access to `http(s)` sites | Needed to inject the decoys into any site that might probe for a wallet, and to read the active tab's host for the toolbar dot and popup. |

## Contact

Questions: open an issue at
<https://github.com/censync/web3-honeypot-extension/issues>.
