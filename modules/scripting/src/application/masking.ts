import { MASK, Redactor, isSecretName } from '@api-client/logging';
import type { BodyPreview, ConsoleEntry, Header } from '../domain/index.js';

const redactor = new Redactor();

/** The values of headers that carry secrets are replaced by the mask. */
export function maskHeaders(headers: readonly Header[]): Header[] {
  return headers.map(({ name, value }) => ({ name, value: isSecretName(name) ? MASK : value }));
}

/** The password of the address and the values of parameters that carry secrets are replaced by the mask. */
export function maskUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  let changed = false;
  if (parsed.password !== '') {
    parsed.password = MASK;
    changed = true;
  }
  for (const [name] of [...parsed.searchParams]) {
    if (isSecretName(name)) {
      parsed.searchParams.set(name, MASK);
      changed = true;
    }
  }
  return changed ? parsed.toString() : url;
}

const contentTypeOf = (headers: readonly Header[]): string =>
  headers.find((header) => header.name.toLowerCase() === 'content-type')?.value.toLowerCase() ?? '';

function maskJson(text: string): string {
  try {
    const parsed: unknown = JSON.parse(text);
    const masked = JSON.stringify(redactor.value(parsed), null, 2);
    return masked === JSON.stringify(parsed, null, 2) ? text : masked;
  } catch {
    return text;
  }
}

function maskForm(text: string): string {
  const params = new URLSearchParams(text);
  const secrets = [...params.keys()].filter(isSecretName);
  if (secrets.length === 0) return text;
  for (const name of secrets) params.set(name, MASK);
  return params.toString();
}

/** The fields of a JSON or form body that carry secrets are replaced by the mask; other bodies are shown as they are. */
export function maskBody(body: BodyPreview | undefined, headers: readonly Header[]): BodyPreview | undefined {
  if (body?.omitted !== 'none') return body;
  const type = contentTypeOf(headers);
  if (type.includes('json')) return { ...body, text: maskJson(body.text) };
  if (type.includes('x-www-form-urlencoded')) return { ...body, text: maskForm(body.text) };
  return body;
}

/** The entry with every secret replaced by the mask. */
export function maskEntry(entry: ConsoleEntry): ConsoleEntry {
  return {
    ...entry,
    url: maskUrl(entry.url),
    requestHeaders: maskHeaders(entry.requestHeaders),
    responseHeaders: maskHeaders(entry.responseHeaders),
    requestBody: maskBody(entry.requestBody, entry.requestHeaders),
    responseBody: maskBody(entry.responseBody, entry.responseHeaders),
  };
}
