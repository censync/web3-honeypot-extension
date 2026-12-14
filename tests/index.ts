/**
 * Aggregates all unit test files so they run under a single `node:test`
 * process via `ts-node` (see the `test` script). No external test runner.
 */

import './host.test';
import './address.test';
import './base58.test';
import './asyncqueue.test';
import './stats.test';
import './stats-summary.test';
import './config-repository.test';
import './config.test';
import './install.test';
import './default-whitelist.test';
import './messages.test';
import './classify-probe.test';
import './format.test';
import './whitelist-button.test';
import './whitelist-view.test';
import './uuid.test';
import './evm-provider.test';
import './namespace-proxy.test';
import './solana-standard.test';
import './discovery.test';
import './registration.test';
import './probe-collector.test';
import './trust-request.test';
import './tab-indicator.test';
