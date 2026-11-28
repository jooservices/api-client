const UNRESERVED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
const SUB_DELIMS = "!$&'()*+,;=";

/** The characters each URL component keeps as they are (RFC 3986); everything else is percent-encoded. */
export const ALLOWED = {
  userinfo: `${UNRESERVED}${SUB_DELIMS}:`,
  path: `${UNRESERVED}${SUB_DELIMS}:@/`,
  query: `${UNRESERVED}${SUB_DELIMS}:@/?`,
  fragment: `${UNRESERVED}${SUB_DELIMS}:@/?`,
} as const;

const PERCENT_ESCAPE = /^%[0-9A-Fa-f]{2}/;
const VARIABLE = /^\{\{[^{}]*\}\}/;

function encodeCharacter(character: string): string {
  return [...new TextEncoder().encode(character)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('');
}

/**
 * Percent-encodes what the component does not allow. Existing `%XX` escapes and `{{variables}}` are left alone, so
 * encoding twice gives the same result.
 */
export function encodeComponent(text: string, allowed: string): string {
  let result = '';
  let rest = text;
  while (rest.length > 0) {
    const kept = PERCENT_ESCAPE.exec(rest) ?? VARIABLE.exec(rest);
    if (kept !== null) {
      result += kept[0];
      rest = rest.slice(kept[0].length);
      continue;
    }
    const character = String.fromCodePoint(rest.codePointAt(0) ?? 0);
    result += allowed.includes(character) ? character : encodeCharacter(character);
    rest = rest.slice(character.length);
  }
  return result;
}

/** The right-click action "EncodeURIComponent" on selected text. */
export function encodeSelection(text: string): string {
  return encodeURIComponent(text);
}

/** The right-click action "DecodeURIComponent"; text that is not valid percent-encoding is returned unchanged. */
export function decodeSelection(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
