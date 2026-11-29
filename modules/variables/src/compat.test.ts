import { runCase, startCorpusServer, type CorpusServer } from '@api-client/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRECEDENCE, ScopeChain, newVariable, resolveText, type ScopeKind } from './index.js';

let server: CorpusServer;
beforeAll(async () => {
  server = await startCorpusServer();
});
afterAll(async () => {
  await server.close();
});

const entry = (scopes: readonly ScopeKind[], expected: string): { id: string; group: string; collection: object } => ({
  id: `precedence ${scopes.join('+')}`,
  group: 'variables',
  collection: {
    info: { name: 'p', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
    variable: [
      { key: 'baseUrl', value: server.baseUrl },
      ...(scopes.includes('collection') ? [{ key: 'who', value: 'collection' }] : []),
    ],
    item: [
      {
        name: 'p',
        event: [
          ...(scopes.includes('local')
            ? [{ listen: 'prerequest', script: { exec: ["pm.variables.set('who', 'local');"] } }]
            : []),
          {
            listen: 'test',
            script: {
              exec: [
                `pm.test('resolved path', () => pm.expect(pm.response.json().path).to.equal('/echo/${expected}'));`,
              ],
            },
          },
        ],
        request: { method: 'GET', header: [], url: '{{baseUrl}}/echo/{{who}}' },
      },
    ],
  },
});

const values = (scope: string): { values: { key: string; value: string; enabled: boolean }[] } => ({
  values: [{ key: 'who', value: scope, enabled: true }],
});

describe('compatibility: scope precedence matches Postman', () => {
  const cases: readonly (readonly ScopeKind[])[] = [
    ['global'],
    ['global', 'collection'],
    ['global', 'collection', 'environment'],
    ['global', 'collection', 'environment', 'data'],
    ['global', 'collection', 'environment', 'data', 'local'],
    ['collection', 'local'],
  ];

  it.each(cases)(
    'Given the name in the scopes %s, when a request is resolved, then ours and postman-runtime agree',
    async (...scopes) => {
      const chain = new ScopeChain(Object.fromEntries(scopes.map((scope) => [scope, [newVariable('who', scope)]])));
      const expected = resolveText('{{who}}', chain).value;
      expect(expected).toBe(PRECEDENCE.find((scope) => scopes.includes(scope)));
      const result = await runCase(entry(scopes, expected), undefined, undefined, {
        ...(scopes.includes('global') ? { globals: values('global') } : {}),
        ...(scopes.includes('environment') ? { environment: values('environment') } : {}),
        ...(scopes.includes('data') ? { data: [{ who: 'data' }], iterationCount: 1 } : {}),
      });
      expect(result.errors).toEqual([]);
      expect(result.assertions).toEqual([{ name: 'resolved path', passed: true }]);
    },
  );
});
