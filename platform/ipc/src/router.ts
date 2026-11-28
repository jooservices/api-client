import type { Channel } from './channel.js';

export type Reply =
  | { ok: true; value: unknown }
  | { ok: false; code: 'UNKNOWN_CHANNEL' | 'FORBIDDEN' | 'INVALID_REQUEST' | 'HANDLER_FAILED' };

export interface RouterOptions {
  /** True when the sender (frame, window) is allowed to call the main process. */
  readonly isTrustedSender: (sender: unknown) => boolean;
  /** Receives every rejected message so it is logged without reaching a handler. */
  readonly onRejected: (channel: string, code: string) => void;
}

type AnyChannel = Channel<never, unknown>;

/** Main-side router: validates the sender and the request schema before any handler runs. */
export class Router {
  private readonly handlers = new Map<string, { channel: AnyChannel; handler: (request: never) => Promise<unknown> }>();

  public constructor(private readonly options: RouterOptions) {}

  public register<Req, Res>(channel: Channel<Req, Res>, handler: (request: Req) => Promise<Res>): void {
    this.handlers.set(channel.name, {
      channel: channel as unknown as AnyChannel,
      handler: handler,
    });
  }

  public async handle(name: string, sender: unknown, raw: unknown): Promise<Reply> {
    const entry = this.handlers.get(name);
    if (entry === undefined) return this.reject(name, 'UNKNOWN_CHANNEL');
    if (!this.options.isTrustedSender(sender)) return this.reject(name, 'FORBIDDEN');
    const parsed = entry.channel.request.safeParse(raw);
    if (!parsed.success) return this.reject(name, 'INVALID_REQUEST');
    try {
      return { ok: true, value: await entry.handler(parsed.data) };
    } catch {
      return this.reject(name, 'HANDLER_FAILED');
    }
  }

  private reject(name: string, code: Extract<Reply, { ok: false }>['code']): Reply {
    this.options.onRejected(name, code);
    return { ok: false, code };
  }
}
