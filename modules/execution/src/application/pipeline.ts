import {
  DEFAULT_REQUEST_AGENT,
  ExecutionError,
  protectionDecision,
  type AuthInput,
  type ExecutionContext,
  type Header,
  type HttpOptions,
  type Protection,
  type RequestAgent,
} from '../domain/index.js';

export const STAGE_ORDER = [
  'snapshot',
  'scope',
  'value',
  'authorize',
  'protection',
  'policy',
  'execute',
  'record',
  'present',
] as const;
export type StageName = (typeof STAGE_ORDER)[number];

export interface SendInput {
  readonly requestId: string;
  readonly protocol?: string;
  readonly method: string;
  readonly url: string;
  readonly headers?: readonly Header[];
  readonly timeoutMs?: number;
  /** The request body as bytes; the caller supplies Content-Type and Content-Length as headers. */
  readonly body?: Uint8Array;
  readonly verifyTls?: boolean;
  readonly http?: Partial<HttpOptions>;
  /** Present when the request is sent in a protected environment. */
  readonly protection?: Protection;
  /** The authorization of the send (own or inherited), with its variables already resolved. */
  readonly auth?: AuthInput;
  /** The agent the person chose and that is available; the desktop agent when missing. */
  readonly agent?: RequestAgent;
}

export interface PrepareStage {
  readonly name: 'scope' | 'value' | 'authorize' | 'protection' | 'policy';
  run(context: ExecutionContext): ExecutionContext;
}

/** No timeout unless one is set (0 means wait for the server). */
export const DEFAULT_TIMEOUT_MS = 0;

/** Snapshot: the request as it is at the moment of Send; later edits do not change it. */
export function snapshotOf(input: SendInput): ExecutionContext {
  return {
    requestId: input.requestId,
    protocol: input.protocol ?? 'http',
    method: input.method,
    url: input.url,
    headers: (input.headers ?? []).map((header) => ({ ...header })),
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    agent: input.agent ?? DEFAULT_REQUEST_AGENT,
    ...(input.body === undefined ? {} : { body: input.body }),
    ...(input.verifyTls === undefined ? {} : { verifyTls: input.verifyTls }),
    ...(input.http === undefined ? {} : { http: input.http }),
    ...(input.protection === undefined ? {} : { protection: input.protection }),
    ...(input.auth === undefined ? {} : { auth: input.auth }),
  };
}

/** Scope and value resolution are identities until variables exist (P03); they keep their place in the order. */
export const scopeStage: PrepareStage = { name: 'scope', run: (context) => context };
export const valueStage: PrepareStage = { name: 'value', run: (context) => context };

/** Turns an authorization into the headers it adds; it throws when the configuration cannot be sent. */
export type Authorizer = (auth: AuthInput) => readonly Header[];

/** Turns an authorization into the query parameters it appends to the URL (an API key sent in the query). */
export type QueryAuthorizer = (auth: AuthInput) => readonly Header[];

/** The URL with the parameters appended before any fragment, each name and value percent-encoded. */
function withQuery(url: string, params: readonly Header[]): string {
  if (params.length === 0) return url;
  const hash = url.indexOf('#');
  const base = hash === -1 ? url : url.slice(0, hash);
  const fragment = hash === -1 ? '' : url.slice(hash);
  const text = params.map(({ name, value }) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`).join('&');
  const glue = !base.includes('?') ? '?' : /[?&]$/.test(base) ? '' : '&';
  return `${base}${glue}${text}${fragment}`;
}

/**
 * Authorization: the headers of the authorization are added after the values are in. A header the user wrote with
 * the same name wins (it replaces the generated one, as the hidden headers view shows). The authorization is removed
 * from the context, so that a secret reaches neither an adapter nor an event; a configuration that cannot be sent
 * stops the send like any invalid request.
 */
export function authorizeStage(authorizer: Authorizer, queryAuthorizer?: QueryAuthorizer): PrepareStage {
  return {
    name: 'authorize',
    run: (context) => {
      const { auth, ...rest } = context;
      if (auth === undefined) return context;
      let added: readonly Header[];
      let query: readonly Header[] = [];
      try {
        added = authorizer(auth);
        query = queryAuthorizer?.(auth) ?? [];
      } catch (error) {
        throw new ExecutionError('invalid', error instanceof Error ? error.message : String(error));
      }
      const written = new Set(context.headers.map((header) => header.name.toLowerCase()));
      const fresh = added.filter((header) => !written.has(header.name.toLowerCase()));
      return { ...rest, url: withQuery(context.url, query), headers: [...context.headers, ...fresh] };
    },
  };
}

/**
 * Production protection: a write in a protected environment is only sent when the person confirmed it. A script
 * cannot confirm, so its write is refused; the refusal reaches the Console like any failed send.
 */
export const protectionStage: PrepareStage = {
  name: 'protection',
  run: (context) => {
    const { protection } = context;
    if (protection === undefined) return context;
    const decision = protectionDecision(context.method, protection);
    if (decision === 'allow') return context;
    const where = protection.environmentName;
    throw new ExecutionError(
      'protected',
      decision === 'refuse'
        ? `A script may not send ${context.method} ${context.url} in the protected environment "${where}".`
        : `${context.method} ${context.url} needs a confirmation in the protected environment "${where}".`,
    );
  },
};

/** Network policy: only http and https URLs are executed. */
export const policyStage: PrepareStage = {
  name: 'policy',
  run: (context) => {
    let url: URL;
    try {
      url = new URL(context.url);
    } catch {
      throw new ExecutionError('invalid', 'The URL is not valid.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new ExecutionError('invalid', `The scheme "${url.protocol}" is not supported.`);
    }
    return context;
  },
};

/** The stages before the network, composed in the documented order. */
export class RequestPipeline {
  public constructor(
    private readonly stages: readonly PrepareStage[] = [scopeStage, valueStage, protectionStage, policyStage],
  ) {}

  public get names(): readonly string[] {
    return ['snapshot', ...this.stages.map((stage) => stage.name)];
  }

  public prepare(input: SendInput): ExecutionContext {
    return this.stages.reduce((context, stage) => stage.run(context), snapshotOf(input));
  }
}
