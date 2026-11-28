const UNRESERVED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
const SUB_DELIMS = "!$&'()*+,;=";

/** The characters each URL component keeps as they are (RFC 3986); everything else is percent-encoded. */
export const ALLOWED = {
  userinfo: `${UNRESERVED}${SUB_DELIMS}:`,
  path: `${UNRESERVED}${SUB_DELIMS}:@/`,
  query: `${UNRESERVED}${SUB_DELIMS}:@/?`,
  fragment: `${UNRESERVED}${SUB_DELIMS}:@/?`,
} as const;

function encodeCharacter(character: string): string {
  return [...new TextEncoder().encode(character)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('');
}

// Splitting on a capturing group puts the parts to keep at the odd positions.
const KEEP = /(%[0-9A-Fa-f]{2}|\{\{[^{}]*\}\})/;

/**
 * Percent-encodes what the component does not allow. Existing `%XX` escapes and `{{variables}}` are left alone, so
 * encoding twice gives the same result.
 */
export function encodeComponent(text: string, allowed: string): string {
  return text
    .split(KEEP)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : Array.from(part, (character) => (allowed.includes(character) ? character : encodeCharacter(character))).join(
            '',
          ),
    )
    .join('');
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
