import { exportCurl } from './curl/export.js';
import { importCurl, looksLikeCurl } from './curl/import.js';
import type { Exporter, ImportResult, Importer } from './types.js';

/** cURL, the first format; the Import dialog and the command line use the same registry, so they use one converter. */
export const CURL_IMPORTER: Importer = { id: 'curl', label: 'cURL', detect: looksLikeCurl, run: importCurl };
export const CURL_EXPORTER: Exporter = { id: 'curl', label: 'cURL', run: exportCurl };

export const IMPORTERS: readonly Importer[] = [CURL_IMPORTER];
export const EXPORTERS: readonly Exporter[] = [CURL_EXPORTER];

/** The first importer that recognises the text runs; no importer means the text is not a known format. */
export function importText(text: string): ImportResult {
  const importer = IMPORTERS.find((candidate) => candidate.detect(text));
  return importer?.run(text) ?? { ok: false, reason: 'notRecognised', message: 'The text is not in a known format.' };
}

/** The exporter with this id; undefined for an id that is not registered. */
export function findExporter(id: string): Exporter | undefined {
  return EXPORTERS.find((candidate) => candidate.id === id);
}
