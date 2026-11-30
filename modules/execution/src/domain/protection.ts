/** The methods that change data on the server. */
const WRITE_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Where a request comes from: a person who pressed Send, or a script (`pm.sendRequest`, `pm.execution.runRequest`). */
export type RequestOrigin = 'user' | 'script';

/** What the pipeline knows about the protection of the environment a request is sent in (FR-SAFE-01). */
export interface Protection {
  readonly environmentName: string;
  readonly origin: RequestOrigin;
  /** The person confirmed this send in the dialog (or chose to skip the question today). */
  readonly confirmed: boolean;
  /** The request is labelled "writes data", whatever its method says. */
  readonly writesData?: boolean;
}

export type ProtectionDecision = 'allow' | 'ask' | 'refuse';

/** A request writes when its method is a write method or when it is labelled so. */
export function isWrite(method: string, writesData: boolean): boolean {
  return writesData || WRITE_METHODS.has(method.toUpperCase());
}

/**
 * The decision table of the guard: only a write in a protected environment is held back. A person is asked once and
 * the answer travels with the request; a script cannot be asked, so its write is refused.
 */
export function protectionDecision(method: string, protection: Protection | undefined): ProtectionDecision {
  if (protection === undefined || !isWrite(method, protection.writesData === true)) return 'allow';
  if (protection.origin === 'script') return 'refuse';
  return protection.confirmed ? 'allow' : 'ask';
}
