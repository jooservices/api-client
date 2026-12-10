/**
 * Where a request is sent from (BR F-CAP-04): the desktop app sends natively, so no browser CORS limit applies; the
 * browser extension sends with the browser's network identity once it is connected.
 */
export type RequestAgent = 'desktop' | 'browser';

/** The agent of every request that does not ask for another one (FR-CAP-04-1). */
export const DEFAULT_REQUEST_AGENT: RequestAgent = 'desktop';

/** The agents that are always present: the desktop engine is the app itself. */
export const BUILT_IN_AGENTS: readonly RequestAgent[] = ['desktop'];

/**
 * The agent a request is sent from: the one it asks for when that agent is available, the desktop agent otherwise.
 * The browser agent is available only while the extension is connected.
 */
export function selectRequestAgent(
  requested: RequestAgent | undefined,
  available: readonly RequestAgent[] = BUILT_IN_AGENTS,
): RequestAgent {
  return requested !== undefined && available.includes(requested) ? requested : DEFAULT_REQUEST_AGENT;
}
