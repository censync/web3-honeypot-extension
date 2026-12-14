import type { ProbeEvent } from '../common/messaging/messages';
import { toProbeEnvelope } from '../common/messaging/messages';

/** Emits a probe from the MAIN world toward the ISOLATED-world bridge. */
export type ProbeReporter = (probe: ProbeEvent) => void;

/**
 * Reporter backed by `window.postMessage`. The `'/'` target origin restricts
 * delivery to the same origin (and is safe for opaque/sandboxed origins), so the
 * envelope is not sent to cross-origin frames. Same-origin page scripts can still
 * observe it — an inherent MAIN<->extension limitation, acceptable for the
 * honeypot's threat model.
 */
export function createWindowReporter(): ProbeReporter {
  return (probe) => {
    window.postMessage(toProbeEnvelope(probe), '/');
  };
}
