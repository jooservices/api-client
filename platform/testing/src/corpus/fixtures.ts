export interface Fixture {
  readonly type: string;
  readonly body: Buffer | string;
}

/** The smallest valid PNG: one transparent pixel. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const PDF = [
  '%PDF-1.1',
  '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj',
  'trailer<</Root 1 0 R>>',
  '%%EOF',
].join('\n');

/** A JSON array of about the given number of megabytes, one object per line when pretty printed. */
function bigJson(megabytes: number): string {
  const entry = JSON.stringify({ id: 0, name: 'item', tags: ['a', 'b', 'c'], nested: { x: 1, y: [1, 2] } });
  const count = Math.ceil((megabytes * 1024 * 1024) / (entry.length + 1));
  return `[${Array.from({ length: count }, (_, index) => entry.replace('"id":0', `"id":${String(index)}`)).join(',')}]`;
}

/**
 * Named bodies for the end-to-end tests of the response viewer. `host` is the address the client used, so a link in a
 * body points back at the same server.
 */
export function fixture(name: string, host: string, megabytes: number): Fixture | undefined {
  const fixtures: Readonly<Record<string, () => Fixture>> = {
    json: () => ({ type: 'application/json', body: JSON.stringify({ args: { foo: 'bar' }, other: 1 }) }),
    links: () => ({ type: 'application/json', body: JSON.stringify({ next: `http://${host}/echo?via=link` }) }),
    html: () => ({
      type: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body><h1>Preview heading</h1><script>document.title = "script-ran"</script></body></html>',
    }),
    xml: () => ({
      type: 'application/xml',
      body: '<?xml version="1.0"?><root><item>one</item><item>two</item></root>',
    }),
    png: () => ({ type: 'image/png', body: PNG }),
    pdf: () => ({ type: 'application/pdf', body: PDF }),
    binary: () => ({ type: 'application/octet-stream', body: Buffer.from([0, 1, 2, 3, 255]) }),
    latin1: () => ({ type: 'text/plain; charset=iso-8859-1', body: Buffer.from('café', 'latin1') }),
    bigjson: () => ({ type: 'application/json', body: bigJson(megabytes) }),
  };
  return fixtures[name]?.();
}
