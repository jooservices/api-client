import { JSONPath } from 'jsonpath-plus';
import type { DetectedFormat } from './format.js';
import { prettyMarkup } from './markup.js';

export type FilterOutcome =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly error: string };

const message = (error: unknown): string => String(error).replace(/^\w*Error: /, '');

/** JSON with two-space indentation; text that is not valid JSON is returned as it is. */
export function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** The Pretty view of a body: JSON and markup are indented, everything else stays as it is. */
export function prettyText(format: DetectedFormat, text: string): string {
  if (format === 'json') return prettyJson(text);
  if (format === 'xml' || format === 'html') return prettyMarkup(text);
  return text;
}

/** Applies a JSONPath expression to a JSON text; the matches are shown as a JSON array. */
export function filterJson(text: string, expression: string): FilterOutcome {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `The body is not valid JSON: ${message(error)}` };
  }
  try {
    const found: unknown = JSONPath({
      path: expression,
      json: json as null | boolean | number | string | object | unknown[],
      wrap: true,
    });
    return { ok: true, text: JSON.stringify(found, null, 2) };
  } catch (error) {
    return { ok: false, error: `The JSONPath expression is not valid: ${message(error)}` };
  }
}
