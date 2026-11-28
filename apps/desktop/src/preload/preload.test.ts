import { describe, expect, it, vi } from 'vitest';

interface Exposed {
  invoke(channel: string, request: unknown): Promise<unknown>;
  onCloseRequested(listener: () => void): () => void;
}

const exposed = vi.hoisted((): { api: Exposed | undefined; name: string } => ({ api: undefined, name: '' }));
const ipc = vi.hoisted(() => ({
  invoke: vi.fn((_: string, channel: string, request: unknown) =>
    Promise.resolve({ ok: true, value: { channel, request } }),
  ),
  on: vi.fn(),
  removeListener: vi.fn(),
}));

vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (name: string, api: Exposed) => {
      exposed.name = name;
      exposed.api = api;
    },
  },
  ipcRenderer: ipc,
}));

describe('preload', () => {
  it('Given the bridge, when the renderer calls an allowed channel, then it is forwarded and any other channel is refused', async () => {
    await import('./index.js');
    const api = exposed.api;
    if (api === undefined) throw new Error('The bridge was not exposed.');
    expect(exposed.name).toBe('apiClient');
    expect(await api.invoke('app.versions', {})).toEqual({ ok: true, value: { channel: 'app.versions', request: {} } });
    expect(await api.invoke('session.get', {})).toMatchObject({ ok: true });
    expect(await api.invoke('app.other', {})).toEqual({ ok: false, code: 'UNKNOWN_CHANNEL' });
    expect(ipc.invoke).toHaveBeenCalledTimes(2);
  });

  it('Given a close listener, when the main process sends the close event, then it is called; the returned function stops listening', async () => {
    await import('./index.js');
    const api = exposed.api;
    if (api === undefined) throw new Error('The bridge was not exposed.');
    const listener = vi.fn();
    const stop = api.onCloseRequested(listener);
    const [event, handler] = ipc.on.mock.calls[0] as [string, () => void];
    expect(event).toBe('app.closeRequested');
    handler();
    expect(listener).toHaveBeenCalledOnce();
    stop();
    expect(ipc.removeListener).toHaveBeenCalledWith('app.closeRequested', handler);
  });
});
