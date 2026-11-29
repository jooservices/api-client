import { describe, expect, it } from 'vitest';
import { MASK, Redactor, createLogger, isSecretName, type Sink } from './index.js';

const collect = (): { sink: Sink; lines: Record<string, unknown>[] } => {
  const lines: Record<string, unknown>[] = [];
  return { sink: { write: (line) => lines.push(JSON.parse(line) as Record<string, unknown>) }, lines };
};
const now = (): Date => new Date('2026-11-28T10:00:00Z');

describe('isSecretName', () => {
  it('Given names of headers, parameters and fields, when checked, then the ones that carry secrets are recognised', () => {
    const secrets = ['Authorization', 'Set-Cookie', 'x-api-key', 'access_token', 'client_secret', 'password'];
    for (const name of secrets) expect(isSecretName(name)).toBe(true);
    for (const name of ['Content-Type', 'Accept', 'page', 'q']) expect(isSecretName(name)).toBe(false);
    expect(MASK).toBe('***');
  });
});

describe('Redactor', () => {
  it('Given a registered secret, when text contains it, then every occurrence is masked', () => {
    const redactor = new Redactor();
    redactor.register('hunter2-value');
    expect(redactor.text('a hunter2-value b hunter2-value')).toBe('a *** b ***');
  });

  it('Given a very short secret, when registered, then it is ignored so ordinary text is not corrupted', () => {
    const redactor = new Redactor();
    redactor.register('ab');
    expect(redactor.text('about')).toBe('about');
  });

  it('Given an unregistered secret, when text contains it, then it is left as it is', () => {
    const redactor = new Redactor();
    redactor.register('topsecret');
    redactor.unregister('topsecret');
    expect(redactor.text('topsecret')).toBe('topsecret');
  });

  it('Given fields named like secrets, nested objects and arrays, when redacted, then secret names are masked and other values keep their type', () => {
    const redactor = new Redactor();
    redactor.register('s3cr3t-token');
    const result = redactor.value({
      password: 'x',
      Authorization: 'Bearer y',
      n: 1,
      ok: true,
      none: null,
      nested: { apiKey: 'z', text: 'has s3cr3t-token inside' },
      list: ['s3cr3t-token', 2],
    });
    expect(result).toEqual({
      password: '***',
      Authorization: '***',
      n: 1,
      ok: true,
      none: null,
      nested: { apiKey: '***', text: 'has *** inside' },
      list: ['***', 2],
    });
  });
});

describe('logger', () => {
  it('Given an entry containing a secret marked for redaction, when written, then the secret is replaced by a mask', () => {
    const { sink, lines } = collect();
    const redactor = new Redactor();
    redactor.register('my-api-secret');
    createLogger({ sink, redactor, now }).info('using my-api-secret', {
      url: 'https://x/?k=my-api-secret',
      token: 'abc',
    });
    expect(lines).toEqual([
      { time: '2026-11-28T10:00:00.000Z', level: 'info', message: 'using ***', url: 'https://x/?k=***', token: '***' },
    ]);
  });

  it('Given a minimum level, when entries of lower levels are written, then they are dropped', () => {
    const { sink, lines } = collect();
    const log = createLogger({ sink, now, minLevel: 'warn' });
    log.debug('d');
    log.info('i');
    log.warn('w');
    log.error('e');
    expect(lines.map((l) => l['level'])).toEqual(['warn', 'error']);
  });

  it('Given the default options, when debug and info are written, then only info appears and the time is real', () => {
    const { sink, lines } = collect();
    const log = createLogger({ sink });
    log.debug('d');
    log.info('i');
    expect(lines).toHaveLength(1);
    expect(typeof lines[0]?.['time']).toBe('string');
  });

  it('Given a child logger, when it writes, then bound fields are included and call fields override them', () => {
    const { sink, lines } = collect();
    const child = createLogger({ sink, now }).child({ module: 'storage', run: 1 });
    child.info('x', { run: 2 });
    expect(lines[0]).toMatchObject({ module: 'storage', run: 2 });
  });
});
