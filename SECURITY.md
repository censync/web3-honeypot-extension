# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Report them
privately with GitHub's
[private vulnerability reporting](https://github.com/censync/web3-honeypot-extension/security/advisories/new)
for this repository. Include steps to reproduce and the affected version.

We aim to acknowledge reports within a few working days.

## Scope

In scope:

- anything that lets a web page read or change the extension's settings or
  another site's statistics, or whitelist itself without the user confirming in
  extension UI. A page can always inflate its _own_ statistics, because the
  probe channel is observable by design;
- anything that makes the decoy wallets expose more than the configured fake
  address, or execute page-supplied input;
- bypasses of the whitelist's "full yield": the extension injecting into, or
  recording, a trusted or local host;
- a default-whitelist host that is dead, parked or now owned by someone else.
  Reports of this kind can also go in a regular issue.

Out of scope: a site _detecting_ that the wallets are decoys. The honeypot is
detection-only by design and does not try to be undetectable.

## Supported versions

Only the latest released version receives fixes.
