import {
  ExecutionError,
  type ExecutionContext,
  type ExecutionEvent,
  type ExecutionResult,
  type ResponseSummary,
  type Timings,
} from '../domain/index.js';
import { RequestPipeline, type SendInput } from './pipeline.js';
import type { BodySink, BodySinks, ResultRecorder } from './ports.js';
import type { ProtocolRegistry } from './registry.js';

export interface SendRequestDependencies {
  readonly registry: ProtocolRegistry;
  readonly sinks: BodySinks;
  readonly recorder?: ResultRecorder;
  readonly pipeline?: RequestPipeline;
}

type Emit = (event: ExecutionEvent) => void;

type HeadersEvent = Extract<ExecutionEvent, { type: 'headers' }>;
type CompletedEvent = Extract<ExecutionEvent, { type: 'completed' }>;

/** What the events of one request add up to: the response head, the end and the phases of the connection. */
class Observed {
  private head: HeadersEvent | undefined;
  private done: CompletedEvent | undefined;
  private readonly phases: { dnsMs?: number; connectMs?: number; tlsMs?: number } = {};

  public see(event: ExecutionEvent): void {
    if (event.type === 'timing') this.phases[`${event.phase}Ms`] = event.ms;
    else if (event.type === 'headers') this.head = event;
    else if (event.type === 'completed') this.done = event;
  }

  /** The response, once the headers and the end were seen; a connection that ended before is a network failure. */
  public summary(bodyFile: string): ResponseSummary {
    if (this.head === undefined || this.done === undefined) {
      throw new ExecutionError('network', 'The connection ended before the response was complete.');
    }
    return {
      statusCode: this.head.statusCode,
      statusMessage: this.head.statusMessage,
      httpVersion: this.head.httpVersion,
      headers: this.head.headers,
      sizeBytes: this.done.sizeBytes,
      totalMs: this.done.totalMs,
      bodyFile,
      timings: timingsOf(this.phases, this.head.firstByteMs),
      ...(this.head.network === undefined ? {} : { network: this.head.network }),
    };
  }
}

const timingsOf = (phases: Timings, firstByteMs: number | undefined): Timings => ({
  ...phases,
  ...(firstByteMs === undefined ? {} : { firstByteMs }),
});

/** Runs one request through the pipeline: snapshot, scope, value, policy, execute, record, present. */
export class SendRequest {
  private readonly running = new Map<string, AbortController>();
  private readonly pipeline: RequestPipeline;

  public constructor(private readonly deps: SendRequestDependencies) {
    this.pipeline = deps.pipeline ?? new RequestPipeline();
  }

  /** Several requests (different tabs) can be in flight at the same time. */
  public async execute(input: SendInput, onEvent: Emit = () => undefined): Promise<ExecutionResult> {
    const result = await this.run(input, onEvent);
    this.deps.recorder?.record(result);
    return result;
  }

  /** Cancels a request in flight; false when it is not running. */
  public cancel(requestId: string): boolean {
    const controller = this.running.get(requestId);
    if (controller === undefined) return false;
    controller.abort();
    return true;
  }

  private async run(input: SendInput, onEvent: Emit): Promise<ExecutionResult> {
    const sink = this.deps.sinks.open(input.requestId);
    const controller = new AbortController();
    this.running.set(input.requestId, controller);
    try {
      return await this.consume(this.pipeline.prepare(input), sink, controller.signal, onEvent);
    } catch (error) {
      await sink.discard();
      const kind = error instanceof ExecutionError ? error.kind : 'network';
      const message = error instanceof Error ? error.message : String(error);
      onEvent({ type: 'error', kind, message });
      return { requestId: input.requestId, outcome: 'failed', error: { kind, message } };
    } finally {
      this.running.delete(input.requestId);
    }
  }

  private async consume(
    context: ExecutionContext,
    sink: BodySink,
    signal: AbortSignal,
    onEvent: Emit,
  ): Promise<ExecutionResult> {
    const adapter = this.deps.registry.get(context.protocol);
    const observed = new Observed();
    for await (const event of adapter.execute(context, signal)) {
      if (event.type === 'chunk') {
        await sink.write(event.bytes);
        continue;
      }
      onEvent(event);
      observed.see(event);
      if (event.type === 'cancelled') return this.ended(context.requestId, 'cancelled', sink);
      if (event.type === 'error') return this.ended(context.requestId, 'failed', sink, event);
    }
    if (signal.aborted) return this.ended(context.requestId, 'cancelled', sink);
    const response = observed.summary(await sink.finish());
    return { requestId: context.requestId, outcome: 'completed', response };
  }

  private async ended(
    requestId: string,
    outcome: 'cancelled' | 'failed',
    sink: BodySink,
    failure?: Extract<ExecutionEvent, { type: 'error' }>,
  ): Promise<ExecutionResult> {
    await sink.discard();
    return failure === undefined
      ? { requestId, outcome }
      : {
          requestId,
          outcome,
          error: {
            kind: failure.kind,
            message: failure.message,
            ...(failure.code === undefined ? {} : { code: failure.code }),
          },
        };
  }
}
