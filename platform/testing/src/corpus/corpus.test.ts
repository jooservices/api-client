import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CorpusCase } from './corpus.js';
import { buildCorpus, runCase, startCorpusServer, type CorpusServer } from './index.js';
import type { RunnerLike } from './runner.js';

let server: CorpusServer;
beforeAll(async () => {
  server = await startCorpusServer();
});
afterAll(async () => {
  await server.close();
});

const caseOf = (baseUrl: string, id: string): CorpusCase => {
  const entry = buildCorpus(baseUrl).find((c) => c.id === id);
  if (entry === undefined) throw new Error(`No corpus case ${id}`);
  return entry;
};

const withPath = (id: string, path: string): CorpusCase =>
  JSON.parse(JSON.stringify(caseOf(server.baseUrl, id)).replace('/redirect', path)) as CorpusCase;

describe('Postman compatibility corpus seed', () => {
  it('Given the corpus, when built, then it has one case per pm API group and per authorization type', () => {
    const ids = buildCorpus(server.baseUrl).map((entry) => entry.id);
    for (const group of [
      'pm.info',
      'pm.request',
      'pm.response',
      'pm.environment',
      'pm.globals',
      'pm.collectionVariables',
      'pm.variables',
      'pm.iterationData',
      'pm.cookies',
      'pm.execution',
      'pm.sendRequest',
      'pm.visualizer',
    ]) {
      expect(ids).toContain(group);
    }
    for (const type of [
      'noauth',
      'basic',
      'bearer',
      'apikey header',
      'apikey query',
      'oauth1',
      'hawk',
      'awsv4',
      'digest',
    ]) {
      expect(ids).toContain(`auth ${type}`);
    }
  });

  it('Given every case, when run through postman-runtime and postman-sandbox, then every assertion passes with no script or request error', async () => {
    const results = [];
    for (const entry of buildCorpus(server.baseUrl)) results.push(await runCase(entry));
    const failed = results.flatMap((r) => [
      ...r.assertions.filter((a) => !a.passed).map((a) => `${r.id}: ${a.name}`),
      ...r.errors.map((e) => `${r.id}: ${e}`),
    ]);
    expect(failed).toEqual([]);
    expect(results.every((r) => r.assertions.length >= 2)).toBe(true);
  });

  it('Given a request in flight, when the run is aborted, then postman-runtime lets that request finish (cancellation must be done by the executor)', async () => {
    const inFlight = server.nextRequest('/delay');
    const result = await runCase(withPath('redirect', '/delay?ms=1000'), inFlight);
    expect(result.durationMs).toBeGreaterThanOrEqual(1000);
    expect(result.errors).toEqual([]);
  });
});

describe('runner error reporting', () => {
  it('Given a request to a closed port, when run, then the request error is reported', async () => {
    const closed = await startCorpusServer();
    const url = closed.baseUrl;
    await closed.close();
    const result = await runCase(caseOf(url, 'pm.info'));
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('Given a script that throws, when run, then the script error is reported', async () => {
    const entry = withPath('redirect', '/echo');
    const broken = JSON.parse(
      JSON.stringify(entry).replace("pm.test('followed'", "throw new Error('boom'); pm.test('followed'"),
    ) as CorpusCase;
    const result = await runCase(broken);
    expect(result.errors.join(' ')).toContain('boom');
  });

  it('Given a runner that cannot create the run, when run, then the promise rejects with its error', async () => {
    const failing: RunnerLike = {
      run: (_c, _o, callback) => {
        callback(new Error('no run'), undefined as never);
      },
    };
    await expect(runCase(withPath('redirect', '/echo'), undefined, failing)).rejects.toThrow('no run');
  });
});

describe('corpus server', () => {
  it('Given the endpoints, when called, then echo, digest challenge, cookie, redirect and default delay behave', async () => {
    const echo = (await (await fetch(`${server.baseUrl}/echo?q=1`, { method: 'POST', body: 'b' })).json()) as {
      method: string;
      body: string;
    };
    expect(echo).toMatchObject({ method: 'POST', body: 'b' });
    const challenge = await fetch(`${server.baseUrl}/digest`);
    expect(challenge.status).toBe(401);
    expect(challenge.headers.get('www-authenticate')).toContain('Digest');
    expect((await fetch(`${server.baseUrl}/digest`, { headers: { authorization: 'Digest x' } })).status).toBe(200);
    expect((await fetch(`${server.baseUrl}/cookie`)).headers.get('set-cookie')).toContain('session=abc123');
    expect((await fetch(`${server.baseUrl}/redirect`, { redirect: 'manual' })).status).toBe(302);
    expect((await fetch(`${server.baseUrl}/delay`)).status).toBe(200);
  });

  it('Given the stream endpoint, when called with and without a size, then it sends that many megabytes', async () => {
    expect((await (await fetch(`${server.baseUrl}/stream?mb=2`)).arrayBuffer()).byteLength).toBe(2 * 1024 * 1024);
    expect((await (await fetch(`${server.baseUrl}/stream`)).arrayBuffer()).byteLength).toBe(1024 * 1024);
  });
});

describe('response fixtures', () => {
  const get = async (name: string, query = ''): Promise<{ status: number; type: string | null; body: Buffer }> => {
    const response = await fetch(`${server.baseUrl}/fixture/${name}${query}`);
    return {
      status: response.status,
      type: response.headers.get('content-type'),
      body: Buffer.from(await response.arrayBuffer()),
    };
  };

  it('Given each named fixture, when fetched, then it has the type and content the viewer tests rely on', async () => {
    expect(JSON.parse((await get('json')).body.toString())).toEqual({ args: { foo: 'bar' }, other: 1 });
    expect((JSON.parse((await get('links')).body.toString()) as { next: string }).next).toBe(
      `${server.baseUrl}/echo?via=link`,
    );
    expect((await get('html')).body.toString()).toContain('<script>');
    expect((await get('xml')).type).toBe('application/xml');
    expect((await get('png')).body.subarray(1, 4).toString()).toBe('PNG');
    expect((await get('pdf')).body.toString()).toContain('%PDF');
    expect((await get('binary')).type).toBe('application/octet-stream');
    expect((await get('latin1')).body).toEqual(Buffer.from([0x63, 0x61, 0x66, 0xe9]));
  });

  it('Given the big JSON fixture, when fetched, then it is valid JSON of about the size asked', async () => {
    const { body } = await get('bigjson', '?mb=1');
    expect(body.length).toBeGreaterThan(1024 * 1024);
    expect(JSON.parse(body.toString())).toBeInstanceOf(Array);
    expect((await get('bigjson')).body.length).toBeGreaterThan(1024 * 1024);
  });

  it('Given a fixture that does not exist, when fetched, then the answer is 404', async () => {
    expect((await get('nope')).status).toBe(404);
  });
});
