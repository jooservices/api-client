import { describe, expect, it } from 'vitest';
import { BUILT_IN_AGENTS, DEFAULT_REQUEST_AGENT, selectRequestAgent, snapshotOf } from './index.js';

describe('Request agent', () => {
  it('Given no agent is asked for, when the request is snapshotted, then the desktop agent sends it', () => {
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'http://x' }).agent).toBe('desktop');
    expect(DEFAULT_REQUEST_AGENT).toBe('desktop');
  });

  it('Given an agent is asked for, when the request is snapshotted, then the snapshot keeps it', () => {
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'http://x', agent: 'browser' }).agent).toBe('browser');
  });

  it('Given nothing is asked or available, when the agent is selected, then it is the desktop agent', () => {
    expect(selectRequestAgent(undefined)).toBe('desktop');
    expect(selectRequestAgent('desktop')).toBe('desktop');
  });

  it('Given the browser extension is not connected, when the browser agent is asked for, then the desktop agent is used', () => {
    expect(selectRequestAgent('browser')).toBe('desktop');
    expect(selectRequestAgent('browser', BUILT_IN_AGENTS)).toBe('desktop');
  });

  it('Given the browser extension is connected, when the browser agent is asked for, then it is selected', () => {
    expect(selectRequestAgent('browser', ['desktop', 'browser'])).toBe('browser');
    expect(selectRequestAgent(undefined, ['desktop', 'browser'])).toBe('desktop');
  });
});
