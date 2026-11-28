import type { FilterOutcome } from './filters.js';

const messageOf = (error: unknown): string => String(error).replace(/^\w*Error: /, '');

/** The text of one result node: an element is serialised, anything else shows its text. */
function show(node: Node): string {
  return node.nodeType === Node.ELEMENT_NODE ? new XMLSerializer().serializeToString(node) : String(node.textContent);
}

function resultText(result: XPathResult): string {
  switch (result.resultType) {
    case XPathResult.NUMBER_TYPE:
      return String(result.numberValue);
    case XPathResult.STRING_TYPE:
      return result.stringValue;
    case XPathResult.BOOLEAN_TYPE:
      return String(result.booleanValue);
    default: {
      const lines: string[] = [];
      for (let node = result.iterateNext(); node !== null; node = result.iterateNext()) lines.push(show(node));
      return lines.join('\n');
    }
  }
}

/** Applies an XPath expression to an XML or HTML text with the browser's own engine (a DOM is needed, so no worker). */
export function filterXml(text: string, expression: string, kind: 'xml' | 'html'): FilterOutcome {
  const parsed = new DOMParser().parseFromString(text, kind === 'xml' ? 'application/xml' : 'text/html');
  const parseError = parsed.querySelector('parsererror');
  if (parseError !== null) return { ok: false, error: `The body is not valid XML: ${parseError.textContent}`.trim() };
  try {
    return { ok: true, text: resultText(parsed.evaluate(expression, parsed, null, XPathResult.ANY_TYPE, null)) };
  } catch (error) {
    return { ok: false, error: `The XPath expression is not valid: ${messageOf(error)}` };
  }
}
