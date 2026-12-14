/**
 * Lets modules that import `webextension-polyfill` load inside a plain Node test
 * process. The polyfill refuses to initialize unless a `chrome.runtime.id` is
 * present, so we provide a minimal stub. Import this BEFORE any such module.
 */

const globalChrome = globalThis as unknown as {
  chrome?: { runtime?: { id?: string } };
};

if (!globalChrome.chrome) {
  globalChrome.chrome = { runtime: { id: 'web3-honeypot-test' } };
}
