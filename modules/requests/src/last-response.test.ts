import { describe, expect, it } from 'vitest';
import {
  MAX_STORED_BODY_BYTES,
  lastResponseToStore,
  newHttpRequest,
  updateRequestDraft,
  withPersistLastResponse,
  type ResponseSnapshot,
} from './index.js';

const snapshot = (body: Uint8Array): ResponseSnapshot => ({
  statusCode: 200,
  statusMessage: 'OK',
  headers: [{ name: 'Content-Type', value: 'text/plain' }],
  totalMs: 12,
  body,
});

describe('persist last response', () => {
  it('Given a new request, when its settings are read, then the last response is not persisted', () => {
    expect(newHttpRequest().persistLastResponse).toBe(false);
  });

  it('Given the option is switched on and off through the draft or the domain function, when read, then it follows', () => {
    const on = updateRequestDraft(newHttpRequest(), { kind: 'persistLastResponse', persistLastResponse: true });
    expect(on.persistLastResponse).toBe(true);
    expect(withPersistLastResponse(on, false).persistLastResponse).toBe(false);
  });

  it('Given the option is off, when the request is saved with a response, then nothing is stored', () => {
    expect(lastResponseToStore(newHttpRequest(), snapshot(new Uint8Array([1])))).toBeUndefined();
  });

  it('Given the option is on but there is no response, when the request is saved, then nothing is stored', () => {
    expect(lastResponseToStore(withPersistLastResponse(newHttpRequest(), true), undefined)).toBeUndefined();
  });

  it('Given the option is on, when the request is saved, then the status, headers, time and body are stored', () => {
    const request = withPersistLastResponse(newHttpRequest(), true);
    expect(lastResponseToStore(request, snapshot(new TextEncoder().encode('hello')))).toEqual({
      statusCode: 200,
      statusMessage: 'OK',
      headers: [{ name: 'Content-Type', value: 'text/plain' }],
      totalMs: 12,
      bodyBase64: 'aGVsbG8=',
      truncated: false,
    });
  });

  it('Given a body of exactly the limit and one over it, when stored, then only the larger one is cut', () => {
    const request = withPersistLastResponse(newHttpRequest(), true);
    const exact = lastResponseToStore(request, snapshot(new Uint8Array(MAX_STORED_BODY_BYTES)));
    const over = lastResponseToStore(request, snapshot(new Uint8Array(MAX_STORED_BODY_BYTES + 1)));
    expect(exact?.truncated).toBe(false);
    expect(over?.truncated).toBe(true);
    expect(atob(over?.bodyBase64 ?? '')).toHaveLength(MAX_STORED_BODY_BYTES);
  });
});
