/**
 * Dynamically (un)registers the injected content scripts.
 *
 * Two scripts are registered for every non-whitelisted host: the MAIN-world
 * provider (`src/page/index.js`) and the ISOLATED-world bridge
 * (`src/content/bridge.js`). The whitelist becomes `excludeMatches`, so a trusted
 * host receives neither script — the honeypot fully yields there.
 */

import browser from 'webextension-polyfill';

import { hostMatchPattern } from '../common/util/host';

const PROVIDER_SCRIPT_ID = 'honeypot-provider';
const BRIDGE_SCRIPT_ID = 'honeypot-bridge';

/** Only real web pages are in scope (drops file://, ftp://, etc.). */
const MATCH_PATTERNS = ['http://*/*', 'https://*/*'];

/**
 * Local hosts to never inject on, in match-pattern form. This is the subset of
 * {@link isLocalHost} that match patterns can express; the authoritative gate
 * (private-IP ranges, single-label intranet names) lives in ProbeCollector,
 * which drops any local probe that still slips through.
 */
const LOCAL_EXCLUDE_PATTERNS = [
  '*://localhost/*',
  '*://*.localhost/*',
  '*://*.local/*',
  '*://127.0.0.1/*',
];

/**
 * Shape passed to `scripting.registerContentScripts`. Declared explicitly because
 * `world` (MAIN-world support) may post-date the bundled webextension-polyfill
 * types; the API itself exists at runtime under MV3.
 */
export interface HoneypotContentScript {
  id: string;
  js: string[];
  matches: string[];
  excludeMatches: string[];
  runAt: 'document_start';
  world: 'MAIN' | 'ISOLATED';
  allFrames: boolean;
}

export interface ScriptingApi {
  getRegisteredContentScripts(filter: {
    ids: string[];
  }): Promise<Array<{ id: string }>>;
  registerContentScripts(scripts: HoneypotContentScript[]): Promise<void>;
  unregisterContentScripts(filter: { ids: string[] }): Promise<void>;
}

function scripting(): ScriptingApi {
  return (browser as unknown as { scripting: ScriptingApi }).scripting;
}

export class RegistrationManager {
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly api: ScriptingApi = scripting()) {}

  /**
   * Re-registers both scripts with `excludeMatches` derived from the whitelist.
   * Calls are serialized so overlapping triggers (install / startup / whitelist
   * change) cannot interleave into a duplicate-id registration error; a failed
   * run never wedges later ones.
   */
  sync(whitelist: readonly string[]): Promise<void> {
    const run = (): Promise<void> => this.register(whitelist);
    this.chain = this.chain.then(run, run);
    return this.chain;
  }

  private async register(whitelist: readonly string[]): Promise<void> {
    const scripts = RegistrationManager.buildScripts(whitelist);
    const existing = await this.api.getRegisteredContentScripts({
      ids: scripts.map((script) => script.id),
    });
    if (existing.length > 0) {
      await this.api.unregisterContentScripts({
        ids: existing.map((script) => script.id),
      });
    }
    await this.api.registerContentScripts(scripts);
  }

  static buildScripts(whitelist: readonly string[]): HoneypotContentScript[] {
    const excludeMatches = [
      ...whitelist.map(hostMatchPattern),
      ...LOCAL_EXCLUDE_PATTERNS,
    ];
    return [
      {
        id: PROVIDER_SCRIPT_ID,
        js: ['src/page/index.js'],
        matches: MATCH_PATTERNS,
        excludeMatches,
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: true,
      },
      {
        id: BRIDGE_SCRIPT_ID,
        js: ['src/content/bridge.js'],
        matches: MATCH_PATTERNS,
        excludeMatches,
        runAt: 'document_start',
        world: 'ISOLATED',
        allFrames: true,
      },
    ];
  }
}
