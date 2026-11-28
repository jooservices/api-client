import { createTestDatabase } from '@api-client/testing';
import { profileMigrations } from '@api-client/profiles';
import { describe, expect, it } from 'vitest';
import { SqliteCustomMethodRepository, requestMigrations } from './adapters/index.js';
import {
  CustomMethods,
  InvalidMethodError,
  NotAvailableError,
  ProtocolLockedError,
  createRequest,
  markSaved,
  switchRequestType,
  updateRequestDraft,
  type CustomMethodRepository,
} from './index.js';

describe('create request', () => {
  it('Given HTTP, when created, then an untitled GET request with an empty URL comes back; other types are not available yet', () => {
    expect(createRequest('http')).toMatchObject({ protocol: 'http', name: 'Untitled Request', method: 'GET', url: '' });
    expect(() => createRequest('grpc')).toThrow(NotAvailableError);
    expect(() => createRequest('grpc')).toThrow('"grpc" cannot be created yet.');
  });
});

describe('update request draft', () => {
  it('Given each kind of change, when applied, then the matching part of the request changes', () => {
    let request = createRequest('http');
    request = updateRequestDraft(request, { kind: 'url', url: 'https://h.test/:id?a=1' });
    expect(request.params).toHaveLength(1);
    expect(request.pathVariables).toHaveLength(1);
    request = updateRequestDraft(request, {
      kind: 'params',
      params: [{ enabled: true, key: 'b', value: '2', description: '' }],
    });
    expect(request.url).toBe('https://h.test/:id?b=2');
    request = updateRequestDraft(request, {
      kind: 'pathVariables',
      pathVariables: [{ key: 'id', value: '9', description: '' }],
    });
    expect(request.pathVariables[0]?.value).toBe('9');
    request = updateRequestDraft(request, { kind: 'method', method: 'POST' });
    request = updateRequestDraft(request, { kind: 'name', name: 'Create' });
    request = updateRequestDraft(request, { kind: 'encoding', encodeUrlAutomatically: false });
    request = updateRequestDraft(request, { kind: 'verifyTls', verifyTls: false });
    expect(request).toMatchObject({ method: 'POST', name: 'Create', encodeUrlAutomatically: false, verifyTls: false });
    expect(() => updateRequestDraft(request, { kind: 'method', method: 'no good' })).toThrow(InvalidMethodError);
  });
});

describe('switch request type', () => {
  it('Given an unsaved request, when switched, then the protocol changes; a saved request refuses', () => {
    const request = createRequest('http');
    expect(switchRequestType(request, 'kafka').protocol).toBe('kafka');
    expect(() => switchRequestType(markSaved(request), 'kafka')).toThrow(ProtocolLockedError);
  });
});

describe('custom methods', () => {
  const memory = (): CustomMethodRepository & { added: string[] } => {
    const added: string[] = [];
    return { added, list: () => [...added], add: (_profile, method) => added.push(method) };
  };

  it('Given a custom method, when remembered twice, then it is stored once and standard methods are not stored', () => {
    const repository = memory();
    const methods = new CustomMethods(repository);
    expect(methods.remember('p', 'PURGE')).toEqual(['PURGE']);
    expect(methods.remember('p', 'PURGE')).toEqual(['PURGE']);
    expect(methods.remember('p', 'GET')).toEqual(['PURGE']);
    expect(methods.list('p')).toEqual(['PURGE']);
    expect(() => methods.remember('p', 'not valid')).toThrow(InvalidMethodError);
  });

  it('Given the SQLite repository, when methods are remembered, then they are kept per profile and removed with the profile', async () => {
    const db = await createTestDatabase([...profileMigrations, ...requestMigrations]);
    for (const id of ['a', 'b']) {
      db.connection
        .prepare(
          "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
        )
        .run(id);
    }
    const repository = new SqliteCustomMethodRepository(db.connection, () => new Date('2026-11-28T10:00:00Z'));
    const methods = new CustomMethods(repository);
    methods.remember('a', 'PURGE');
    methods.remember('a', 'LINK');
    methods.remember('b', 'COPY');
    expect(methods.list('a')).toEqual(['LINK', 'PURGE']);
    expect(methods.list('b')).toEqual(['COPY']);
    repository.add('a', 'PURGE');
    expect(methods.list('a')).toHaveLength(2);
    const defaultClock = new SqliteCustomMethodRepository(db.connection);
    defaultClock.add('b', 'MOVE');
    expect(methods.list('b')).toEqual(['COPY', 'MOVE']);
    db.connection.prepare("DELETE FROM profile WHERE id = 'a'").run();
    expect(methods.list('a')).toEqual([]);
    db.dispose();
  });
});
