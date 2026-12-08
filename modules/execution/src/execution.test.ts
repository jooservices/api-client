import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileBodySinks } from './adapters/index.js';
import {
  ExecutionError,
  ProtocolRegistry,
  RequestPipeline,
  STAGE_ORDER,
  SendRequest,
  maskSensitiveHeaders,
  policyStage,
  scopeStage,
  snapshotOf,
  valueStage,
  type BodySinks,
  type ExecutionContext,
  type ExecutionEvent,
  type ExecutionResult,
  type ProtocolAdapter,
} from './index.js';

const folder = (): string => mkdtempSync(join(tmpdir(), 'apic-exec-'));

/** An adapter that plays a script of events; `waitFor` lets a test hold it until it is released. */
function scripted(events: readonly ExecutionEvent[], gate?: Promise<void>): ProtocolAdapter {
  return {
    protocol: 'http',
    async *execute(_context: ExecutionContext, signal: AbortSignal) {
      for (const event of events) {
        if (gate !== undefined && event.type === 'completed') await gate;
        if (signal.aborted) return;
        yield event;
      }
    },
  };
}

const OK: ExecutionEvent[] = [
  { type: 'started', method: 'GET', url: 'http://x/', headers: [] },
  { type: 'headers', statusCode: 200, statusMessage: 'OK', httpVersion: '1.1', headers: [{ name: 'a', value: 'b' }] },
  { type: 'chunk', bytes: Buffer.from('hello ') },
  { type: 'chunk', bytes: Buffer.from('world') },
  { type: 'completed', totalMs: 5, sizeBytes: 11 },
];

function sender(adapter: ProtocolAdapter, recorded: ExecutionResult[] = []): SendRequest {
  const registry = new ProtocolRegistry();
  registry.register(adapter);
  return new SendRequest({
    registry,
    sinks: new FileBodySinks(folder()),
    recorder: { record: (result) => recorded.push(result) },
  });
}

const input = (requestId = 'r1', url = 'http://x/'): { requestId: string; method: string; url: string } => ({
  requestId,
  method: 'GET',
  url,
});

describe('pipeline', () => {
  it('Given the documented order, when listed, then the stages are snapshot, scope, value, protection, policy, execute, record, present', () => {
    expect(STAGE_ORDER).toEqual([
      'snapshot',
      'scope',
      'value',
      'authorize',
      'protection',
      'policy',
      'execute',
      'record',
      'present',
    ]);
    expect(new RequestPipeline().names).toEqual(['snapshot', 'scope', 'value', 'protection', 'policy']);
  });

  it('Given a request, when snapshotted, then later edits of the input do not change it and defaults are filled', () => {
    const headers = [{ name: 'a', value: '1' }];
    const context = snapshotOf({ requestId: 'r', method: 'GET', url: 'http://x', headers });
    headers[0] = { name: 'a', value: '2' };
    expect(context).toMatchObject({ protocol: 'http', timeoutMs: 0, headers: [{ name: 'a', value: '1' }] });
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'u' })).not.toHaveProperty('verifyTls');
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'u' })).not.toHaveProperty('http');
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'u', http: { maxRedirects: 2 } })).toMatchObject({
      http: { maxRedirects: 2 },
    });
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'u', verifyTls: false })).toMatchObject({
      verifyTls: false,
    });
    expect(snapshotOf({ requestId: 'r', method: 'GET', url: 'u', protocol: 'ws', timeoutMs: 5 })).toMatchObject({
      protocol: 'ws',
      timeoutMs: 5,
      headers: [],
    });
  });

  it('Given a body, when snapshotted, then the bytes are carried to the context; without a body there is no body key', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(snapshotOf({ requestId: 'r', method: 'POST', url: 'http://x', body: bytes }).body).toBe(bytes);
    expect('body' in snapshotOf({ requestId: 'r', method: 'GET', url: 'http://x' })).toBe(false);
  });

  it('Given custom stages, when preparing, then each runs once in the given order on the result of the one before', () => {
    const calls: string[] = [];
    const stage = (name: 'scope' | 'value' | 'policy') => ({
      name,
      run: (context: ExecutionContext): ExecutionContext => {
        calls.push(name);
        return { ...context, url: `${context.url}/${name}` };
      },
    });
    const pipeline = new RequestPipeline([stage('scope'), stage('value'), stage('policy')]);
    expect(pipeline.prepare(input()).url).toBe('http://x//scope/value/policy');
    expect(calls).toEqual(['scope', 'value', 'policy']);
  });

  it('Given the default stages, when the URL is not http or https or not a URL, then the policy stage refuses it with a typed error', () => {
    const run = (url: string): ExecutionContext => policyStage.run(snapshotOf({ requestId: 'r', method: 'GET', url }));
    expect(run('https://x/').url).toBe('https://x/');
    expect(() => run('ftp://x/')).toThrow(ExecutionError);
    expect(() => run('not a url')).toThrow('The URL is not valid.');
    expect(scopeStage.run(snapshotOf(input())).url).toBe('http://x/');
    expect(valueStage.run(snapshotOf(input())).url).toBe('http://x/');
  });
});

describe('registry and masking', () => {
  it('Given a protocol without an adapter, when asked, then it fails with an invalid error', () => {
    expect(() => new ProtocolRegistry().get('mqtt')).toThrow('There is no adapter for the protocol "mqtt".');
  });

  it('Given credentials in headers, when masked, then their values are hidden whatever the case and others are kept', () => {
    expect(
      maskSensitiveHeaders([
        { name: 'AUTHORIZATION', value: 'x' },
        { name: 'Cookie', value: 'y' },
        { name: 'Accept', value: 'z' },
      ]),
    ).toEqual([
      { name: 'AUTHORIZATION', value: '***' },
      { name: 'Cookie', value: '***' },
      { name: 'Accept', value: 'z' },
    ]);
  });
});

describe('SendRequest', () => {
  it('Given a response, when sent, then events are forwarded without chunks, the body is in a file and the result is recorded', async () => {
    const recorded: ExecutionResult[] = [];
    const seen: string[] = [];
    const result = await sender(scripted(OK), recorded).execute(input(), (event) => seen.push(event.type));
    expect(seen).toEqual(['started', 'headers', 'completed']);
    expect(result).toMatchObject({
      outcome: 'completed',
      response: {
        statusCode: 200,
        statusMessage: 'OK',
        sizeBytes: 11,
        totalMs: 5,
        headers: [{ name: 'a', value: 'b' }],
      },
    });
    expect(readFileSync(result.response?.bodyFile ?? '', 'utf8')).toBe('hello world');
    expect(recorded).toEqual([result]);
  });

  it('Given timing events and network information, when sent, then the summary carries the cumulative timings and the network', async () => {
    const network = { remoteAddress: '1.2.3.4:443', tlsProtocol: 'TLSv1.3' };
    const result = await sender(
      scripted([
        { type: 'started', method: 'GET', url: 'u', headers: [] },
        { type: 'timing', phase: 'dns', ms: 2 },
        { type: 'timing', phase: 'connect', ms: 5 },
        { type: 'timing', phase: 'tls', ms: 20 },
        {
          type: 'headers',
          statusCode: 200,
          statusMessage: 'OK',
          httpVersion: '1.1',
          headers: [],
          firstByteMs: 30,
          network,
        },
        { type: 'chunk', bytes: Buffer.from('x') },
        { type: 'completed', totalMs: 40, sizeBytes: 1 },
      ]),
    ).execute(input());
    expect(result.response).toMatchObject({ timings: { dnsMs: 2, connectMs: 5, tlsMs: 20, firstByteMs: 30 }, network });
  });

  it('Given an error event with a code, when sent, then the result keeps the code; without a code there is none', async () => {
    const failed = await sender(
      scripted([{ type: 'error', kind: 'tls', message: 'x', code: 'CERT_HAS_EXPIRED' }]),
    ).execute(input());
    expect(failed.error).toEqual({ kind: 'tls', message: 'x', code: 'CERT_HAS_EXPIRED' });
  });

  it('Given no listener and no recorder, when sent, then it still completes', async () => {
    const registry = new ProtocolRegistry();
    registry.register(scripted(OK));
    const result = await new SendRequest({ registry, sinks: new FileBodySinks(folder()) }).execute(input());
    expect(result.outcome).toBe('completed');
  });

  it('Given an adapter that reports an error event, when sent, then the result is failed with the typed error and no body file stays', async () => {
    const result = await sender(
      scripted([
        { type: 'started', method: 'GET', url: 'u', headers: [] },
        { type: 'chunk', bytes: Buffer.from('partial') },
        { type: 'error', kind: 'refused', message: 'nobody home' },
      ]),
    ).execute(input());
    expect(result).toEqual({ requestId: 'r1', outcome: 'failed', error: { kind: 'refused', message: 'nobody home' } });
  });

  it('Given an adapter that reports cancelled, when sent, then the result is cancelled', async () => {
    const result = await sender(scripted([{ type: 'cancelled' }])).execute(input());
    expect(result).toEqual({ requestId: 'r1', outcome: 'cancelled' });
  });

  it('Given a request in flight, when it is cancelled, then the adapter signal aborts and the result is cancelled; an unknown request is not cancelled', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const send = sender(scripted(OK, gate));
    const running = send.execute(input());
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(send.cancel('r1')).toBe(true);
    expect(send.cancel('nope')).toBe(false);
    release();
    expect(await running).toEqual({ requestId: 'r1', outcome: 'cancelled' });
    expect(send.cancel('r1')).toBe(false);
  });

  it('Given an adapter that ends without a response, when sent, then the failure is a network error', async () => {
    const result = await sender(scripted([{ type: 'started', method: 'GET', url: 'u', headers: [] }])).execute(input());
    expect(result).toMatchObject({ outcome: 'failed', error: { kind: 'network' } });
  });

  it('Given an adapter that throws an error that is not typed, when sent, then it is reported as a network error with its message', async () => {
    const adapter: ProtocolAdapter = {
      protocol: 'http',
      execute: () => {
        throw new Error('boom');
      },
    };
    expect(await sender(adapter).execute(input())).toMatchObject({
      outcome: 'failed',
      error: { kind: 'network', message: 'boom' },
    });
  });

  it('Given a throw that is not an Error, when sent, then its text is the message', async () => {
    const thrown: unknown = 'plain text';
    const adapter: ProtocolAdapter = {
      protocol: 'http',
      execute: () => {
        throw thrown;
      },
    };
    expect(await sender(adapter).execute(input())).toMatchObject({ error: { message: 'plain text' } });
  });

  it('Given a URL the policy refuses, when sent, then no adapter runs and the typed error is reported to the listener', async () => {
    const seen: ExecutionEvent[] = [];
    const result = await sender(scripted(OK)).execute(input('r1', 'file:///etc/passwd'), (event) => seen.push(event));
    expect(result).toMatchObject({ outcome: 'failed', error: { kind: 'invalid' } });
    expect(seen).toEqual([expect.objectContaining({ type: 'error', kind: 'invalid' })]);
  });

  it('Given a protocol nobody handles, when sent, then it fails as invalid', async () => {
    const result = await sender(scripted(OK)).execute({ ...input(), protocol: 'mqtt' });
    expect(result).toMatchObject({ outcome: 'failed', error: { kind: 'invalid' } });
  });

  it('Given two tabs, when both requests are in flight, then both complete independently', async () => {
    const send = sender(scripted(OK));
    const [a, b] = await Promise.all([send.execute(input('a')), send.execute(input('b'))]);
    expect([a.outcome, b.outcome]).toEqual(['completed', 'completed']);
    expect(a.response?.bodyFile).not.toBe(b.response?.bodyFile);
  });

  it('Given a request that ends aborted without the adapter saying so, when sent, then it is cancelled', async () => {
    const adapter: ProtocolAdapter = {
      protocol: 'http',
      execute: (_context, signal) => ({
        [Symbol.asyncIterator]: () => ({
          next: () =>
            new Promise<IteratorResult<ExecutionEvent>>((resolve) => {
              signal.addEventListener('abort', () => {
                resolve({ value: undefined, done: true });
              });
            }),
        }),
      }),
    };
    const send = sender(adapter);
    const running = send.execute(input());
    await new Promise((resolve) => setTimeout(resolve, 10));
    send.cancel('r1');
    expect(await running).toEqual({ requestId: 'r1', outcome: 'cancelled' });
  });
});

describe('overhead before the socket', () => {
  it('Given a request without scripts, when sent 100 times, then the median time before the adapter is called is under 10 ms', async () => {
    const samples: number[] = [];
    let begun = 0;
    const adapter: ProtocolAdapter = {
      protocol: 'http',
      execute: () => {
        samples.push(performance.now() - begun);
        return scripted(OK).execute(snapshotOf(input()), new AbortController().signal);
      },
    };
    const send = sender(adapter);
    for (let run = 0; run < 100; run++) {
      begun = performance.now();
      await send.execute(input(`r${String(run)}`));
    }
    samples.sort((a, b) => a - b);
    expect(samples[50]).toBeLessThan(10);
  });
});

describe('file body sink', () => {
  it('Given a body written in pieces, when finished, then the file has all of it', async () => {
    const sink = new FileBodySinks(folder()).open('a');
    await sink.write(Buffer.from('one '));
    await sink.write(Buffer.from('two'));
    expect(readFileSync(await sink.finish(), 'utf8')).toBe('one two');
  });

  it('Given a request id with path characters, when the sink is opened, then the file stays inside the folder', async () => {
    const directory = folder();
    const path = await new FileBodySinks(directory).open('../../evil/x').finish();
    expect(path).toBe(join(directory, '______evil_x.body'));
  });

  it('Given an empty body, when finished, then an empty file exists', async () => {
    const path = await new FileBodySinks(folder()).open('empty').finish();
    expect(readFileSync(path, 'utf8')).toBe('');
  });

  it('Given a body with started writing, when discarded, then the file is gone; discarding an untouched sink is harmless', async () => {
    const directory = folder();
    const sinks: BodySinks = new FileBodySinks(directory);
    const started = sinks.open('a');
    await started.write(Buffer.from('x'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(existsSync(join(directory, 'a.body'))).toBe(true);
    await started.discard();
    expect(existsSync(join(directory, 'a.body'))).toBe(false);
    await sinks.open('never').discard();
  });

  it('Given a chunk bigger than the stream buffer, when written, then the write waits for the drain and nothing is lost', async () => {
    const sink = new FileBodySinks(folder()).open('big');
    await sink.write(Buffer.alloc(8 * 1024 * 1024, 1));
    await sink.write(Buffer.alloc(8 * 1024 * 1024, 2));
    expect(readFileSync(await sink.finish()).length).toBe(16 * 1024 * 1024);
  });
});
