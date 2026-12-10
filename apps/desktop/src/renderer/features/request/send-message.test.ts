import { newHttpRequest, withHeaders, withUrl } from '@api-client/requests';
import { describe, expect, it } from 'vitest';
import { sendMessageOf } from './send-message.js';

const request = withHeaders(withUrl(newHttpRequest(), 'https://a.test/x'), [
  { enabled: true, key: 'X-A', value: '1', description: '' },
]);

describe('the message of a request', () => {
  it('Given a request, when the message of a send is made, then it carries the headers the client adds as well as the written ones', () => {
    const names = sendMessageOf(request, { requestId: 'r' }).headers.map((header) => header.name);
    expect(names).toContain('X-A');
    expect(names).toContain('User-Agent');
  });

  it('Given a request, when the message of the Code panel is made, then it carries only the headers the person wrote', () => {
    expect(sendMessageOf(request, { requestId: 'r' }, true).headers).toEqual([{ name: 'X-A', value: '1' }]);
  });
});
