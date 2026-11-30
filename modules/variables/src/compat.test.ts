import { runCase, startCorpusServer, type CorpusServer } from '@api-client/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostmanDynamicVariableProvider } from './adapters/index.js';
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

describe('TC-P03-S04-02: compatibility: dynamic variables match Postman output formats', () => {
  const provider = new PostmanDynamicVariableProvider();

  const cases: readonly { readonly name: string; readonly format: RegExp }[] = [
    { name: '$guid', format: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i },
    { name: '$randomUUID', format: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i },
    { name: '$timestamp', format: /^\d+$/ },
    { name: '$isoTimestamp', format: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/ },
    { name: '$randomInt', format: /^\d+$/ },
    { name: '$randomHexColor', format: /^#[0-9a-f]{6}$/i },
    { name: '$randomIP', format: /^(\d{1,3}\.){3}\d{1,3}$/ },
    { name: '$randomIPV6', format: /^([0-9a-f]{1,4}:){7}[0-9a-f]{1,4}$/i },
    { name: '$randomMACAddress', format: /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i },
    { name: '$randomSemver', format: /^\d+\.\d+\.\d+$/ },
    { name: '$randomCountryCode', format: /^[A-Z]{2}$/ },
    { name: '$randomCurrencyCode', format: /^[A-Z]{3}$/ },
    { name: '$randomPrice', format: /^\d+\.\d{2}$/ },
    { name: '$randomEmail', format: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    { name: '$randomExampleEmail', format: /^[^\s@]+@example\.(com|net|org)$/ },
    { name: '$randomUrl', format: /^https?:\/\/\S+$/ },
    { name: '$randomImageUrl', format: /^http:\/\/placeimg\.com\/640\/480$/ },
    { name: '$randomImageDataUri', format: /^data:image\/svg\+xml;charset=UTF-8,.+/ },
    { name: '$randomLoremSlug', format: /^[a-z]+(-[a-z]+)*$/ },
  ];

  it('Given a corpus request with dynamic variables across groups, when run in postman-runtime and resolved by our provider, then output formats match', async () => {
    const payload = Object.fromEntries(cases.map(({ name }) => [name.slice(1), `{{${name}}}`]));
    const collection = {
      info: { name: 'dynamic', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
      item: [
        {
          name: 'dynamic-vars',
          event: [
            {
              listen: 'test',
              script: {
                exec: [
                  'const received = JSON.parse(pm.response.json().body);',
                  'pm.test("all dynamic variables substituted", () => {',
                  '  for (const value of Object.values(received)) {',
                  '    pm.expect(String(value)).to.not.include("{{");',
                  '  }',
                  '});',
                  ...cases.map(
                    ({ name, format }) =>
                      `pm.test(${JSON.stringify(name)}, () => pm.expect(String(received[${JSON.stringify(name.slice(1))}])).to.match(${format.toString()}));`,
                  ),
                ],
              },
            },
          ],
          request: {
            method: 'POST',
            header: [{ key: 'Content-Type', value: 'application/json' }],
            body: { mode: 'raw', raw: JSON.stringify(payload) },
            url: `${server.baseUrl}/echo`,
          },
        },
      ],
    };

    const result = await runCase({ id: 'dynamic-variables', group: 'variables', collection });
    expect(result.errors).toEqual([]);
    expect(result.assertions.every((assertion) => assertion.passed)).toBe(true);

    const ours = Object.fromEntries(
      cases.map(({ name }) => [name, resolveText(`{{${name}}}`, new ScopeChain({}), provider).value]),
    );
    for (const { name, format } of cases) {
      expect(ours[name]).toMatch(format);
    }
  });
});
