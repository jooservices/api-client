import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { ExecutionEvent } from '@api-client/execution';
import { BLANK_FIELD, emptyBody, serializeBody, type Body, type BodyIo } from '@api-client/requests';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpAdapter } from './http-adapter.js';

interface Received {
  readonly headers: IncomingHttpHeaders;
  readonly bytes: Buffer;
}

let server: Server;
let url: string;
let received: Received | undefined;

beforeAll(async () => {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received = { headers: request.headers, bytes: Buffer.concat(chunks) };
      response.end('ok');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/upload`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.closeAllConnections();
    server.close(() => {
      resolve();
    });
  });
});

const io: BodyIo = { readFile: (path) => readFile(path), boundary: () => 'TESTBOUNDARY' };

/** Sends a body the way the app does: serialize, add the headers the body sets, run the real adapter. */
async function send(body: Body): Promise<Received> {
  const serialized = await serializeBody(body, io);
  const headers = [
    ...(serialized?.contentType === undefined ? [] : [{ name: 'Content-Type', value: serialized.contentType }]),
    ...(serialized === undefined ? [] : [{ name: 'Content-Length', value: String(serialized.bytes.length) }]),
  ];
  const events: ExecutionEvent[] = [];
  const signal = new AbortController().signal;
  for await (const event of new HttpAdapter().execute(
    {
      requestId: 'r',
      protocol: 'http',
      method: 'POST',
      url,
      headers,
      timeoutMs: 5000,
      ...(serialized === undefined ? {} : { body: serialized.bytes }),
    },
    signal,
  )) {
    events.push(event);
  }
  expect(events.at(-1)?.type).toBe('completed');
  if (received === undefined) throw new Error('The server received nothing.');
  return received;
}

const file = (content: Uint8Array, name: string): string => {
  const path = join(mkdtempSync(join(tmpdir(), 'apic-body-')), name);
  writeFileSync(path, content);
  return path;
};

describe('bodies sent over HTTP to a local server', () => {
  it('Given form-data with a text row and a file row with several files, when sent, then the server receives multipart data with the boundary in the header', async () => {
    const first = file(Buffer.from('FIRST'), 'one.txt');
    const second = file(Buffer.from('SECOND'), 'two.txt');
    const result = await send({
      schemaVersion: 1,
      mode: 'formData',
      fields: [
        { ...BLANK_FIELD, key: 'title', value: 'Hello' },
        { ...BLANK_FIELD, key: 'docs', kind: 'file', files: [first, second], contentType: 'text/plain' },
      ],
    });
    expect(result.headers['content-type']).toBe('multipart/form-data; boundary=TESTBOUNDARY');
    expect(result.headers['content-length']).toBe(String(result.bytes.length));
    const text = result.bytes.toString('utf8');
    expect(text).toContain('Content-Disposition: form-data; name="title"\r\n\r\nHello\r\n');
    expect(text).toContain('name="docs"; filename="one.txt"\r\nContent-Type: text/plain\r\n\r\nFIRST\r\n');
    expect(text).toContain('name="docs"; filename="two.txt"\r\nContent-Type: text/plain\r\n\r\nSECOND\r\n');
    expect(text.endsWith('--TESTBOUNDARY--\r\n')).toBe(true);
  });

  it('Given urlencoded rows, when sent, then the values are encoded and the content type is set', async () => {
    const result = await send({
      schemaVersion: 1,
      mode: 'urlEncoded',
      rows: [{ enabled: true, key: 'q', value: 'a b&c', description: '' }],
    });
    expect(result.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(result.bytes.toString('utf8')).toBe('q=a+b%26c');
  });

  it('Given binary mode with a file, when sent, then the exact bytes arrive and no content type is set', async () => {
    const bytes = randomBytes(5000);
    const result = await send({ schemaVersion: 1, mode: 'binary', path: file(bytes, 'data.bin') });
    expect(result.bytes.equals(bytes)).toBe(true);
    expect(result.headers['content-type']).toBeUndefined();
    expect(result.headers['content-length']).toBe('5000');
  });

  it('Given a GraphQL body, when sent, then the server receives GraphQL over HTTP: JSON with the query and the variables', async () => {
    const result = await send({
      schemaVersion: 1,
      mode: 'graphql',
      query: 'query($n: Int) { items(first: $n) { id } }',
      variables: '{"n": 3}',
    });
    expect(result.headers['content-type']).toBe('application/json');
    expect(JSON.parse(result.bytes.toString('utf8'))).toEqual({
      query: 'query($n: Int) { items(first: $n) { id } }',
      variables: { n: 3 },
    });
  });

  it.each([
    ['text', 'text/plain'],
    ['javascript', 'application/javascript'],
    ['json', 'application/json'],
    ['html', 'text/html'],
    ['xml', 'application/xml'],
  ] as const)(
    'Given raw %s, when sent, then the text arrives unchanged with the content type %s',
    async (language, type) => {
      const result = await send({ schemaVersion: 1, mode: 'raw', language, text: 'héllo', allowComments: false });
      expect(result.headers['content-type']).toBe(type);
      expect(result.bytes.toString('utf8')).toBe('héllo');
    },
  );

  it('Given no body, when sent, then nothing is sent as a body', async () => {
    const result = await send(emptyBody('none'));
    expect(result.bytes).toHaveLength(0);
    expect(result.headers['content-type']).toBeUndefined();
  });
});
