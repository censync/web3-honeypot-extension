# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-14

First public release.

### Added

- Decoy wallets, injected at `document_start` on every `http(s)` page that is
  not trusted:
  - MetaMask, Trust Wallet and Coinbase Wallet (`window.ethereum` and EIP-6963);
  - Phantom (`window.solana` and Solana Wallet Standard);
  - Keplr, Argent X, Braavos, Bybit Wallet and Bitget Wallet.
- Detection-only behaviour. A configurable fake address is returned per network;
  signing and transactions are always rejected.
- Probe logging, including wallet discovery (`eip6963:requestProvider` and the
  Wallet Standard handshake). Each probe is classified into a request kind:
  presence, address, chainId, signature, transaction or other.
- Per-host statistics (one visit per page load, plus a per-kind breakdown) and
  Today / Week / Total counters.
- Per-tab toolbar status dot (trusted, first probe, repeat prober).
- Optional in-page notice banner in a closed Shadow DOM. Its _Add to
  whitelist…_ button is confirmed in the options page, so a page cannot
  click-jack its way onto the whitelist.
- A curated default whitelist of well-known Web3 hosts. It is re-derived on
  every update, so dropped hosts leave existing installs too. Custom hosts are
  supported.
- Prerendered pages that are never opened are not counted. Local and intranet
  hosts (private IPs, single-label names) are left untouched.
- Compact popup, plus a full options page with Activity and Settings tabs.
  System, light and dark themes.
