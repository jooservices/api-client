import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { IpcError, Router, createBridge, createClient, defineChannel } from './index.js';

const echo = defineChannel('echo', z.object({ text: z.string() }), z.object({ text: z.string() }));
const rejected: string[] = [];
const router = (): Router => {
  rejected.length = 0;
  const r = new Router({
    isTrustedSender: (sender) => sender === 'trusted',
    onRejected: (channel, code) => rejected.push(`${channel}:${code}`),
  });
  r.register(echo, (request) => Promise.resolve({ text: request.text.toUpperCase() }));
  return r;
};

describe('router', () => {
  it('Given a valid request from a trusted sender, when handled, then the handler result returns', async () => {
    expect(await router().handle('echo', 'trusted', { text: 'a' })).toEqual({ ok: true, value: { text: 'A' } });
  });

  it('Given a message that does not match its schema, when received, then it is rejected and logged without reaching a handler', async () => {
    const r = router();
    expect(await r.handle('echo', 'trusted', { text: 5 })).toEqual({ ok: false, code: 'INVALID_REQUEST' });
    expect(rejected).toEqual(['echo:INVALID_REQUEST']);
  });

  it('Given an unknown channel or an untrusted sender, when received, then each is rejected with its own code', async () => {
    const r = router();
    expect(await r.handle('nope', 'trusted', {})).toEqual({ ok: false, code: 'UNKNOWN_CHANNEL' });
    expect(await r.handle('echo', 'evil', { text: 'a' })).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(rejected).toEqual(['nope:UNKNOWN_CHANNEL', 'echo:FORBIDDEN']);
  });

  it('Given a handler that throws, when handled, then the reply is HANDLER_FAILED without the error text', async () => {
    const r = router();
    r.register(echo, () => Promise.reject(new Error('secret detail')));
    expect(await r.handle('echo', 'trusted', { text: 'a' })).toEqual({ ok: false, code: 'HANDLER_FAILED' });
  });
});

describe('client and bridge', () => {
  const wire = (r: Router) => createBridge([echo], (channel, request) => r.handle(channel, 'trusted', request));

  it('Given a bridge to the router, when the client calls a channel, then the validated response returns', async () => {
    const call = createClient(wire(router()));
    expect(await call(echo, { text: 'x' })).toEqual({ text: 'X' });
  });

  it('Given a failing reply, when the client calls, then it throws an IpcError with the code', async () => {
    const call = createClient(() => Promise.resolve({ ok: false, code: 'FORBIDDEN' }));
    await expect(call(echo, { text: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN', name: 'IpcError' });
    await expect(call(echo, { text: 'x' })).rejects.toBeInstanceOf(IpcError);
  });

  it('Given a request or a response that breaks its schema, when the client calls, then it throws before or after the wire', async () => {
    const call = createClient(() => Promise.resolve({ ok: true, value: { text: 1 } }));
    await expect(call(echo, { text: 'x' })).rejects.toThrow();
    await expect(call(echo, { text: 3 } as never)).rejects.toThrow();
  });

  it('Given a channel that is not exposed by the bridge, when called, then it is refused', async () => {
    const bridge = wire(router());
    expect(await bridge('other', {})).toEqual({ ok: false, code: 'UNKNOWN_CHANNEL' });
  });
});
