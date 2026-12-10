import { describe, expect, it } from 'vitest';
import {
  ExecutionError,
  RequestPipeline,
  authorizeStage,
  policyStage,
  protectionStage,
  scopeStage,
  snapshotOf,
  valueStage,
  type AuthInput,
} from './index.js';

const AUTH: AuthInput = { type: 'bearer', fields: { token: 't-1' } };
const bearer = (auth: AuthInput): { name: string; value: string }[] => [
  { name: 'Authorization', value: `Bearer ${auth.fields['token'] ?? ''}` },
];

/** Something thrown that is not an Error object, as a third-party library may do. */
const rejection = (value: unknown): Error => value as Error;

const input = (over: { auth?: AuthInput; headers?: { name: string; value: string }[] } = {}) => ({
  requestId: 'r1',
  method: 'GET',
  url: 'https://example.test/',
  ...over,
});

describe('the authorize stage', () => {
  it('Given a request without authorization, then the context is returned as it is', () => {
    const context = snapshotOf(input());
    expect(authorizeStage(bearer).run(context)).toBe(context);
  });

  it('Given an authorization, then its headers are added and the authorization leaves the context', () => {
    const context = authorizeStage(bearer).run(
      snapshotOf(input({ auth: AUTH, headers: [{ name: 'X-A', value: '1' }] })),
    );
    expect(context.headers).toEqual([
      { name: 'X-A', value: '1' },
      { name: 'Authorization', value: 'Bearer t-1' },
    ]);
    expect(context).not.toHaveProperty('auth');
  });

  it('Given the user wrote an Authorization header, then it wins over the generated one', () => {
    const written = [{ name: 'authorization', value: 'Custom abc' }];
    const context = authorizeStage(bearer).run(snapshotOf(input({ auth: AUTH, headers: written })));
    expect(context.headers).toEqual(written);
  });

  it('Given a configuration that cannot be sent, then the send fails as invalid with the message', () => {
    const refuse = authorizeStage(() => {
      throw new Error('The token is missing.');
    });
    expect(() => refuse.run(snapshotOf(input({ auth: AUTH })))).toThrow(
      expect.objectContaining({ kind: 'invalid', message: 'The token is missing.' }) as Error,
    );
    const odd = authorizeStage(() => {
      throw rejection('plain');
    });
    expect(() => odd.run(snapshotOf(input({ auth: AUTH })))).toThrow(ExecutionError);
  });

  it('Given the stages in the documented order, then the authorization is applied after the values and before the policy', () => {
    const pipeline = new RequestPipeline([
      scopeStage,
      valueStage,
      authorizeStage(bearer),
      protectionStage,
      policyStage,
    ]);
    expect(pipeline.names).toEqual(['snapshot', 'scope', 'value', 'authorize', 'protection', 'policy']);
    expect(pipeline.prepare(input({ auth: AUTH })).headers).toEqual([{ name: 'Authorization', value: 'Bearer t-1' }]);
  });
});

describe('the authorize stage with query parameters', () => {
  const key = (): { name: string; value: string }[] => [{ name: 'api key', value: 'a&b' }];
  const run = (url: string, query: typeof key = key): string =>
    authorizeStage(() => [], query).run(snapshotOf({ ...input({ auth: AUTH }), url })).url;

  it('Given an API key in the query, then it is appended to the URL, encoded, before any fragment', () => {
    expect(run('https://example.test/p')).toBe('https://example.test/p?api%20key=a%26b');
    expect(run('https://example.test/p?x=1')).toBe('https://example.test/p?x=1&api%20key=a%26b');
    expect(run('https://example.test/p?')).toBe('https://example.test/p?api%20key=a%26b');
    expect(run('https://example.test/p?x=1&')).toBe('https://example.test/p?x=1&api%20key=a%26b');
    expect(run('https://example.test/p#top')).toBe('https://example.test/p?api%20key=a%26b#top');
  });

  it('Given no query parameter, then the URL is unchanged', () => {
    expect(run('https://example.test/p', () => [])).toBe('https://example.test/p');
    const plain = authorizeStage(() => []).run(snapshotOf({ ...input({ auth: AUTH }), url: 'https://example.test/p' }));
    expect(plain.url).toBe('https://example.test/p');
  });

  it('Given the query authorizer throws, then the send fails as invalid', () => {
    expect(() =>
      authorizeStage(
        () => [],
        () => {
          throw new Error('The key needs a name.');
        },
      ).run(snapshotOf(input({ auth: AUTH }))),
    ).toThrow(expect.objectContaining({ kind: 'invalid' }) as Error);
  });
});
