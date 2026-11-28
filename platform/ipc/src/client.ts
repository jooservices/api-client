import type { Channel } from './channel.js';
import type { Reply } from './router.js';

export type Invoke = (channel: string, request: unknown) => Promise<Reply>;

export class IpcError extends Error {
  public readonly code: string;

  public constructor(code: string) {
    super(`IPC call failed: ${code}`);
    this.name = 'IpcError';
    this.code = code;
  }
}

/** Renderer-side client: validates the request before sending and the response after receiving. */
export function createClient(invoke: Invoke): <Req, Res>(channel: Channel<Req, Res>, request: Req) => Promise<Res> {
  return async (channel, request) => {
    const reply = await invoke(channel.name, channel.request.parse(request));
    if (!reply.ok) throw new IpcError(reply.code);
    return channel.response.parse(reply.value);
  };
}

/**
 * Preload bridge generator: exposes only the listed channels, so the renderer cannot call anything else
 * even if it learns another channel name.
 */
export function createBridge(channels: readonly { readonly name: string }[], invoke: Invoke): Invoke {
  const allowed = new Set(channels.map((c) => c.name));
  return (channel, request) =>
    allowed.has(channel) ? invoke(channel, request) : Promise.resolve({ ok: false, code: 'UNKNOWN_CHANNEL' });
}
