import { newHttpRequest, serializeRequest, withUrl, type Body } from '@api-client/requests';
import { describe, expect, it } from 'vitest';
import type { NodeView } from '../collections/api.js';
import type { SavedApi, SavedContent } from './saved-api.js';
import { curlOfSaved } from './saved-curl.js';

const NODE = { id: 'n1', name: 'Get item' } as NodeView;

function savedWith(read: Awaited<ReturnType<SavedApi['read']>>): SavedApi {
  return {
    read: () => Promise.resolve(read),
    save: () => Promise.reject(new Error('unused')),
    update: () => Promise.reject(new Error('unused')),
  };
}

const content = (value: SavedContent['content']): Awaited<ReturnType<SavedApi['read']>> => ({
  ok: true,
  value: { node: NODE, content: value },
});

describe('curlOfSaved', () => {
  it('Given a saved request, when it is read as cURL, then the command is returned', async () => {
    const request = withUrl(newHttpRequest(), 'https://a.test/items?id=1');
    const result = await curlOfSaved(savedWith(content(serializeRequest(request))), 'n1');
    expect(result).toEqual({ ok: true, value: expect.stringContaining(`curl 'https://a.test/items?id=1'`) as string });
  });

  it('Given a read that fails, when it is read as cURL, then the reason is returned', async () => {
    expect(await curlOfSaved(savedWith({ ok: false, message: 'Gone.' }), 'n1')).toEqual({
      ok: false,
      message: 'Gone.',
    });
  });

  it('Given a request with no content or content that is not a request, then the answer says it has nothing saved', async () => {
    for (const value of [undefined, 'not json']) {
      expect(await curlOfSaved(savedWith(content(value)), 'n1')).toEqual({
        ok: false,
        message: 'The request has no saved content.',
      });
    }
  });

  it('Given GraphQL variables that are not JSON, when it is read as cURL, then the reason is returned', async () => {
    const body: Body = { schemaVersion: 1, mode: 'graphql', query: '{ me }', variables: '{' };
    const request = { ...withUrl(newHttpRequest(), 'https://a.test'), body };
    const result = await curlOfSaved(savedWith(content(serializeRequest(request))), 'n1');
    expect(result).toEqual({ ok: false, message: 'The GraphQL variables are not valid JSON.' });
  });
});
