import type { Header } from './events.js';

const SENSITIVE = new Set(['authorization', 'proxy-authorization', 'cookie', 'set-cookie', 'x-api-key']);
const MASK = '***';

/** Events and logs never carry the value of a header that holds a credential. */
export function maskSensitiveHeaders(headers: readonly Header[]): Header[] {
  return headers.map((header) =>
    SENSITIVE.has(header.name.toLowerCase()) ? { name: header.name, value: MASK } : header,
  );
}
