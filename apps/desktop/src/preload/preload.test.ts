import { describe, expect, it, vi } from 'vitest';

const exposed = vi.hoisted(() => ({
  api: undefined as ((channel: string, request: unknown) => Promise<unknown>) | undefined,
  name: '',
}));
const invoke = vi.hoisted(() =>
  vi.fn((_: string, channel: string, request: unknown) => Promise.resolve({ ok: true, value: { channel, request } })),
);

vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (name: string, api: typeof exposed.api) => {
      exposed.name = name;
      exposed.api = api;
    },
  },
  ipcRenderer: { invoke },
}));

describe('preload', () => {
  it('Given the bridge, when the renderer calls an allowed channel, then it is forwarded and any other channel is refused', async () => {
    await import('./index.js');
    expect(exposed.name).toBe('apiClient');
    expect(await exposed.api?.('app.versions', {})).toEqual({
      ok: true,
      value: { channel: 'app.versions', request: {} },
    });
    expect(await exposed.api?.('app.other', {})).toEqual({ ok: false, code: 'UNKNOWN_CHANNEL' });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
