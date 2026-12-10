import type { Invoke } from '@api-client/ipc';
import { describe, expect, it } from 'vitest';
import { createProxyApi } from './api.js';

describe('the proxy api', () => {
  it('Given the channels, when each call is made, then it uses its channel and returns the answer', async () => {
    const seen: [string, unknown][] = [];
    const invoke: Invoke = (channel, request) => {
      seen.push([channel, request]);
      const answers: Record<string, unknown> = {
        'proxy.passwordState': { hasPassword: true },
        'proxy.setPassword': { ok: false },
        'proxy.clearPassword': { cleared: true },
      };
      return Promise.resolve({ ok: true, value: answers[channel] }) as never;
    };
    const api = createProxyApi(invoke);
    expect(await api.hasPassword()).toBe(true);
    expect(await api.setPassword('pw')).toBe(false);
    await api.clearPassword();
    expect(seen).toEqual([
      ['proxy.passwordState', {}],
      ['proxy.setPassword', { password: 'pw' }],
      ['proxy.clearPassword', {}],
    ]);
  });
});
