import { describe, expect, it } from 'vitest';
import { CURL_EXPORTER, CURL_IMPORTER, EXPORTERS, IMPORTERS, findExporter, importText } from './index.js';

describe('registry', () => {
  it('registers cURL as the first importer and exporter', () => {
    expect(IMPORTERS).toEqual([CURL_IMPORTER]);
    expect(EXPORTERS).toEqual([CURL_EXPORTER]);
    expect(CURL_IMPORTER.id).toBe('curl');
    expect(CURL_EXPORTER.label).toBe('cURL');
  });

  it('imports text through the importer that recognises it', () => {
    const result = importText('curl -X POST https://a.test/x');
    expect(result).toMatchObject({ ok: true, request: { method: 'POST', url: 'https://a.test/x' } });
  });

  it('says when no importer recognises the text', () => {
    expect(importText('GET https://a.test')).toEqual({
      ok: false,
      reason: 'notRecognised',
      message: 'The text is not in a known format.',
    });
  });

  it('finds an exporter by id', () => {
    expect(findExporter('curl')).toBe(CURL_EXPORTER);
    expect(findExporter('nope')).toBeUndefined();
  });

  it('exports and imports through the same converter', () => {
    const imported = importText('curl -H "X-A: 1" https://a.test');
    if (!imported.ok) throw new Error(imported.message);
    expect(CURL_EXPORTER.run(imported.request)).toBe(`curl 'https://a.test' \\\n  -H 'X-A: 1'`);
  });
});
