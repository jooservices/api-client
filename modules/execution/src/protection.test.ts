import { describe, expect, it } from 'vitest';
import {
  ExecutionError,
  RequestPipeline,
  SkipToday,
  isWrite,
  protectionDecision,
  protectionStage,
  snapshotOf,
  type Protection,
} from './index.js';

const guard = (over: Partial<Protection> = {}): Protection => ({
  environmentName: 'Production',
  origin: 'user',
  confirmed: false,
  ...over,
});

describe('which requests write', () => {
  it('Given the write methods in any letter case, when checked, then they write; the others do not unless labelled', () => {
    for (const method of ['POST', 'put', 'Patch', 'DELETE']) expect(isWrite(method, false)).toBe(true);
    for (const method of ['GET', 'HEAD', 'OPTIONS']) expect(isWrite(method, false)).toBe(false);
    expect(isWrite('GET', true)).toBe(true);
  });
});

describe('guard decision table', () => {
  it.each([
    ['no protection', 'POST', undefined, 'allow'],
    ['a read in a protected environment', 'GET', guard(), 'allow'],
    ['a write nobody confirmed', 'POST', guard(), 'ask'],
    ['a write the person confirmed', 'DELETE', guard({ confirmed: true }), 'allow'],
    ['a write from a script', 'PUT', guard({ origin: 'script' }), 'refuse'],
    [
      'a write from a script that says it was confirmed',
      'PATCH',
      guard({ origin: 'script', confirmed: true }),
      'refuse',
    ],
    ['a read labelled "writes data"', 'GET', guard({ writesData: true }), 'ask'],
    ['a read labelled "writes data" and confirmed', 'GET', guard({ writesData: true, confirmed: true }), 'allow'],
    ['a read from a script labelled "writes data"', 'GET', guard({ writesData: true, origin: 'script' }), 'refuse'],
  ] as const)('Given %s, when decided, then the answer is %s', (_name, method, protection, expected) => {
    expect(protectionDecision(method, protection)).toBe(expected);
  });
});

describe('protection stage', () => {
  const failure = (run: () => unknown): ExecutionError => {
    try {
      run();
    } catch (error) {
      if (error instanceof ExecutionError) return error;
    }
    throw new Error('An ExecutionError was expected.');
  };
  const context = (method: string, protection?: Protection) =>
    snapshotOf({
      requestId: 'r',
      method,
      url: 'https://api.test/x',
      ...(protection === undefined ? {} : { protection }),
    });

  it('Given a request that is allowed, when the stage runs, then the context passes unchanged', () => {
    const allowed = context('POST', guard({ confirmed: true }));
    expect(protectionStage.run(allowed)).toBe(allowed);
    expect(protectionStage.run(context('POST'))).toMatchObject({ method: 'POST' });
  });

  it('Given a write nobody confirmed, when the stage runs, then it fails with kind protected and names method, URL and environment', () => {
    const error = failure(() => protectionStage.run(context('POST', guard())));
    expect(error.kind).toBe('protected');
    expect(error.message).toContain('POST https://api.test/x');
    expect(error.message).toContain('"Production"');
    expect(error.message).toContain('confirmation');
  });

  it('Given a write from a script, when the stage runs, then it is refused and the message says a script may not send it', () => {
    const error = failure(() => protectionStage.run(context('DELETE', guard({ origin: 'script', confirmed: true }))));
    expect(error.kind).toBe('protected');
    expect(error.message).toContain('A script may not send DELETE');
  });

  it('Given the default pipeline, when a protected write is prepared, then it stops before the network policy', () => {
    const pipeline = new RequestPipeline();
    expect(() => pipeline.prepare({ requestId: 'r', method: 'PUT', url: 'ftp://x', protection: guard() })).toThrow(
      /protected environment/,
    );
    const confirmed = pipeline.prepare({
      requestId: 'r',
      method: 'PUT',
      url: 'https://x',
      protection: guard({ confirmed: true }),
    });
    expect(confirmed.protection?.environmentName).toBe('Production');
  });
});

describe('do not ask again today', () => {
  it('Given a request skipped today, when asked later the same day, then it is skipped; another request is not', () => {
    const skip = new SkipToday();
    skip.skip('req-1', new Date(2026, 10, 30, 9, 0));
    expect(skip.isSkipped('req-1', new Date(2026, 10, 30, 23, 59))).toBe(true);
    expect(skip.isSkipped('req-2', new Date(2026, 10, 30, 9, 0))).toBe(false);
  });

  it('Given a request skipped today, when midnight has passed, then the question returns, including across a month end', () => {
    const skip = new SkipToday();
    skip.skip('req-1', new Date(2026, 10, 30, 23, 59));
    expect(skip.isSkipped('req-1', new Date(2026, 11, 1, 0, 0))).toBe(false);
    skip.skip('req-1', new Date(2026, 11, 1, 8, 5));
    expect(skip.isSkipped('req-1', new Date(2026, 11, 1, 20, 0))).toBe(true);
  });
});
