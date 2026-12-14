/**
 * In-page notice banner — the `notice` alert mode.
 *
 * A non-whitelisted site that reaches for a wallet gets a small banner, shown at
 * most once (the bridge calls `show` once per page load). It is rendered in a
 * CLOSED Shadow DOM so the page's styles cannot affect it and our markup cannot
 * leak into the page; all text is set via `textContent` (the shared `el`/`button`
 * helpers never use innerHTML). The page can still remove or cover the host node —
 * this is an advisory notice, not a security boundary. That is why "Add to
 * whitelist…" never trusts the site itself: it only asks the worker to open the
 * options page, where the user confirms in extension-owned UI.
 */

import { button, el } from '../ui/dom';

export class NoticeBanner {
  private root: HTMLElement | null = null;

  /** @param onTrust invoked when the user asks to trust the site. */
  constructor(private readonly onTrust: () => void) {}

  show(siteHost: string): void {
    if (this.root) {
      return;
    }
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = STYLES;
    shadow.append(style, this.card(siteHost));
    (document.body ?? document.documentElement).append(host);
    this.root = host;
  }

  private dismiss(): void {
    this.root?.remove();
    this.root = null;
  }

  private card(siteHost: string): HTMLElement {
    const close = button('✕', () => this.dismiss(), 'close');
    close.setAttribute('aria-label', 'Dismiss');

    const trust = button(
      'Add to whitelist…',
      (event) => {
        if (!event.isTrusted) {
          return;
        }
        this.onTrust();
        this.dismiss();
      },
      'trust'
    );

    return el('div', { className: 'card' }, [
      el('div', { className: 'header' }, [
        el('span', { className: 'title', text: '⚠ Web3 Honeypot' }),
        close,
      ]),
      el('div', {
        className: 'body',
        text: `${siteHost} is trying to access a Web3 wallet.`,
      }),
      trust,
    ]);
  }
}

const STYLES = `
  .card {
    position: fixed;
    top: 16px;
    right: 16px;
    z-index: 2147483647;
    width: 280px;
    padding: 12px 14px;
    border-radius: 10px;
    background: #1f2329;
    color: #f0f2f4;
    font: 13px/1.45 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .title {
    font-weight: 600;
    color: #ffce6a;
  }
  .close {
    padding: 2px 4px;
    border: none;
    background: none;
    color: #9aa0a6;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }
  .close:hover {
    color: #f0f2f4;
  }
  .body {
    margin: 6px 0 10px;
    word-break: break-word;
  }
  .trust {
    width: 100%;
    padding: 7px 10px;
    border: 1px solid #3a3f47;
    border-radius: 6px;
    background: #2a2f36;
    color: #f0f2f4;
    font: inherit;
    cursor: pointer;
  }
  .trust:hover {
    background: #333942;
  }
`;
