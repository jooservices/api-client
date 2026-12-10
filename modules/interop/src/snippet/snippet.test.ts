import { BODY_SCHEMA_VERSION, BLANK_FIELD, NO_BODY, type Body } from '@api-client/requests';
import generators from 'postman-code-generators';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLI_TARGET, CliGenerator } from './cli-generator.js';
import { PostmanGenerator } from './postman-generator.js';
import { postmanDefinition } from './postman-request.js';
import { SnippetRegistry, defaultSnippetRegistry } from './registry.js';
import { snippetRequestOf } from './snippet-request.js';
import { DEFAULT_SNIPPET_SETTINGS, type SnippetRequest, type SnippetResult } from './types.js';

const row = (key: string, value: string, enabled = true) => ({ enabled, key, value, description: '' });

const raw = (text: string, language: 'text' | 'json' = 'json'): Body => ({
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'raw',
  language,
  text,
  allowComments: false,
});

const formData: Body = {
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'formData',
  fields: [
    { ...BLANK_FIELD, key: 'name', value: 'Ada', contentType: 'text/plain' },
    { ...BLANK_FIELD, key: 'plain', value: 'Bob' },
    { ...BLANK_FIELD, key: 'avatar', kind: 'file', files: ['photo.png'], contentType: 'image/png' },
    { ...BLANK_FIELD, key: 'docs', kind: 'file', files: ['a.pdf', 'b.pdf'] },
    { ...BLANK_FIELD, key: 'off', value: 'x', enabled: false },
  ],
};

const urlEncoded: Body = {
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'urlEncoded',
  rows: [row('a', '1'), row('b', 'two words'), row('off', 'x', false), row('', 'nokey')],
};

const binary: Body = { schemaVersion: BODY_SCHEMA_VERSION, mode: 'binary', path: 'data/report.bin' };

const graphql: Body = {
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'graphql',
  query: '{ viewer { id } }',
  variables: '{"first":3}',
};

const request = (body: Body, method = 'POST'): SnippetRequest => ({
  method,
  url: 'https://api.example.test/orders?limit=5',
  headers: [
    { name: 'Accept', value: 'application/json' },
    { name: 'X-Token', value: "it's" },
  ],
  body,
});

/** The reference requests every target is snapshotted for. */
const REFERENCE: readonly (readonly [string, SnippetRequest])[] = [
  ['get', request(NO_BODY, 'GET')],
  ['raw json', request(raw('{"id":7,"tags":["a","b"]}'))],
  ['url encoded', request(urlEncoded)],
  ['form data', request(formData)],
  ['binary', request(binary, 'PUT')],
  ['graphql', request(graphql)],
];

afterEach(() => {
  vi.restoreAllMocks();
});

/** The text of a snippet that was made. */
function textOf(result: SnippetResult): string {
  if (!result.ok) throw new Error(result.message);
  return result.text;
}

describe('the registry', () => {
  it('lists the 35 targets of FR-REQ-10-1: the 34 of the Postman generators and the API Client CLI', () => {
    const targets = defaultSnippetRegistry().targets();
    expect(targets).toHaveLength(35);
    expect(new Set(targets.map((target) => target.id)).size).toBe(35);
    expect(targets.map((target) => target.id)).toContain('apiclient:CLI');
    expect(targets.map((target) => target.id)).not.toContain('postman-cli:Postman CLI');
  });

  it('reports a target no generator has', async () => {
    expect(await defaultSnippetRegistry().generate('nope:x', request(NO_BODY), DEFAULT_SNIPPET_SETTINGS)).toEqual({
      ok: false,
      message: 'Unknown target nope:x.',
    });
  });

  it('is built from the generators it is given', async () => {
    const registry = new SnippetRegistry([new CliGenerator()]);
    expect(registry.targets()).toEqual([CLI_TARGET]);
    expect((await registry.generate(CLI_TARGET.id, request(NO_BODY, 'GET'), DEFAULT_SNIPPET_SETTINGS)).ok).toBe(true);
  });
});

describe('snapshots of every target for the reference requests', () => {
  const registry = defaultSnippetRegistry();
  for (const target of registry.targets()) {
    it(target.id, async () => {
      const snippets: Record<string, unknown> = {};
      for (const [name, reference] of REFERENCE) {
        snippets[name] = await registry.generate(target.id, reference, DEFAULT_SNIPPET_SETTINGS);
      }
      expect(snippets).toMatchSnapshot();
    });
  }
});

describe('the settings of the panel', () => {
  const generate = async (settings: Partial<typeof DEFAULT_SNIPPET_SETTINGS>): Promise<string> => {
    const result = await defaultSnippetRegistry().generate('javascript:Fetch', request(raw('{"a": 1}')), {
      ...DEFAULT_SNIPPET_SETTINGS,
      ...settings,
    });
    if (!result.ok) throw new Error(result.message);
    return result.text;
  };

  it('indents with the chosen type and count', async () => {
    expect(await generate({ indentType: 'space', indentCount: 4 })).toContain('\n    method');
    expect(await generate({ indentType: 'tab', indentCount: 1 })).toContain('\n\tmethod');
  });

  it('follows redirects as chosen', async () => {
    expect(await generate({ followRedirects: true })).toContain('redirect: "follow"');
    expect(await generate({ followRedirects: false })).not.toContain('redirect: "follow"');
  });

  it('trims the body as chosen', async () => {
    const trimmed = await defaultSnippetRegistry().generate('javascript:Fetch', request(raw('  {"a": 1}  ')), {
      ...DEFAULT_SNIPPET_SETTINGS,
      trimBody: true,
    });
    const kept = await defaultSnippetRegistry().generate('javascript:Fetch', request(raw('  {"a": 1}  ')), {
      ...DEFAULT_SNIPPET_SETTINGS,
      trimBody: false,
    });
    expect(trimmed).not.toEqual(kept);
  });

  it('applies the timeout to targets that have one', async () => {
    const result = await defaultSnippetRegistry().generate('python:Requests', request(NO_BODY, 'GET'), {
      ...DEFAULT_SNIPPET_SETTINGS,
      timeoutMs: 5000,
    });
    expect(textOf(result)).toContain('timeout');
  });
});

describe('the Postman request definition', () => {
  it('leaves out the rows that are switched off or have no name', () => {
    const definition = postmanDefinition(request(urlEncoded)) as { body: { urlencoded: unknown[] } };
    expect(definition.body.urlencoded).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: 'two words' },
    ]);
  });

  it('keeps one file as a path and several as a list', () => {
    const definition = postmanDefinition(request(formData)) as { body: { formdata: { src?: unknown }[] } };
    expect(definition.body.formdata.map((part) => part.src)).toEqual([
      undefined,
      undefined,
      'photo.png',
      ['a.pdf', 'b.pdf'],
    ]);
  });

  it('has no body for a request without one', () => {
    expect(postmanDefinition(request(NO_BODY, 'GET'))).not.toHaveProperty('body');
  });
});

describe('the Postman generator', () => {
  it('reports an unknown target', async () => {
    expect(await new PostmanGenerator().generate('x:y', request(NO_BODY), DEFAULT_SNIPPET_SETTINGS)).toEqual({
      ok: false,
      message: 'Unknown target x:y.',
    });
  });

  it('reports a GraphQL body whose variables are not JSON instead of throwing', async () => {
    const result = await new PostmanGenerator().generate(
      'curl:cURL',
      request({ ...graphql, variables: 'not json' }),
      DEFAULT_SNIPPET_SETTINGS,
    );
    expect(result.ok).toBe(false);
  });

  it('reports the error of the library, as text or as an error', async () => {
    const convert = vi.spyOn(generators, 'convert');
    convert.mockImplementationOnce((_l, _v, _r, _o, done) => {
      done('Codegen~convert: failed', '');
    });
    convert.mockImplementationOnce((_l, _v, _r, _o, done) => {
      done(new Error('boom'), '');
    });
    const generator = new PostmanGenerator();
    const first = await generator.generate('curl:cURL', request(NO_BODY), DEFAULT_SNIPPET_SETTINGS);
    const second = await generator.generate('curl:cURL', request(NO_BODY), DEFAULT_SNIPPET_SETTINGS);
    expect(first).toEqual({ ok: false, message: 'Codegen~convert: failed' });
    expect(second).toEqual({ ok: false, message: 'boom' });
  });
});

describe('the API Client CLI target', () => {
  const cli = (body: Body, method = 'POST') => new CliGenerator().generate(CLI_TARGET.id, request(body, method));

  it('writes the method, headers and a text body, quoted for Bash', async () => {
    expect(await cli(raw("it's"))).toEqual({
      ok: true,
      text: [
        "apiclient request 'https://api.example.test/orders?limit=5' \\",
        "  --method 'POST' \\",
        "  --header 'Accept: application/json' \\",
        "  --header 'X-Token: it'\\''s' \\",
        "  --body 'it'\\''s'",
      ].join('\n'),
    });
  });

  it('writes a form body as encoded text and has no body option without a body', async () => {
    expect(textOf(await cli(urlEncoded))).toContain("--body 'a=1&b=two+words'");
    expect(textOf(await cli(NO_BODY, 'GET'))).not.toContain('--body');
  });

  it('writes a GraphQL body as its JSON', async () => {
    expect(textOf(await cli(graphql))).toContain('"query"');
  });

  it('says a body of files is not available', async () => {
    expect((await cli(formData)).ok).toBe(false);
    expect((await cli(binary)).ok).toBe(false);
  });

  it('reports bad GraphQL variables and an unknown target', async () => {
    expect((await cli({ ...graphql, variables: '{' })).ok).toBe(false);
    expect((await new CliGenerator().generate('x', request(NO_BODY))).ok).toBe(false);
  });
});

describe('the request of a snippet', () => {
  const source = {
    method: 'POST',
    url: 'https://a.test/',
    headers: [{ name: 'X-A', value: '1' }],
    body: raw('{}'),
    generatedContentType: true,
  };

  it('adds the Content-Type the send makes for the body', () => {
    expect(snippetRequestOf(source).headers).toContainEqual({ name: 'Content-Type', value: 'application/json' });
  });

  it('adds none when the person set one, for a multipart body, or without a body', () => {
    expect(snippetRequestOf({ ...source, generatedContentType: false }).headers).toEqual(source.headers);
    expect(snippetRequestOf({ ...source, body: formData }).headers).toEqual(source.headers);
    expect(snippetRequestOf({ ...source, body: NO_BODY }).headers).toEqual(source.headers);
  });

  it('adds the stored cookies as one Cookie header, after a Cookie header the person wrote', () => {
    expect(snippetRequestOf({ ...source, generatedContentType: false, cookie: 'a=1' }).headers).toContainEqual({
      name: 'Cookie',
      value: 'a=1',
    });
    const written = snippetRequestOf({
      ...source,
      generatedContentType: false,
      headers: [{ name: 'cookie', value: 'z=9' }],
      cookie: 'a=1',
    });
    expect(written.headers).toEqual([{ name: 'Cookie', value: 'z=9; a=1' }]);
  });
});
