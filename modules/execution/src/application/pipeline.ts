import {
  ExecutionError,
  protectionDecision,
  type ExecutionContext,
  type Header,
  type HttpOptions,
  type Protection,
} from '../domain/index.js';

export const STAGE_ORDER = [
  'snapshot',
  'scope',
  'value',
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
}

export interface PrepareStage {
  readonly name: 'scope' | 'value' | 'protection' | 'policy';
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
    ...(input.body === undefined ? {} : { body: input.body }),
    ...(input.verifyTls === undefined ? {} : { verifyTls: input.verifyTls }),
    ...(input.http === undefined ? {} : { http: input.http }),
    ...(input.protection === undefined ? {} : { protection: input.protection }),
  };
}

/** Scope and value resolution are identities until variables exist (P03); they keep their place in the order. */
export const scopeStage: PrepareStage = { name: 'scope', run: (context) => context };
export const valueStage: PrepareStage = { name: 'value', run: (context) => context };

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
