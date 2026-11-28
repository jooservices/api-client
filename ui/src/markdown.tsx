import MarkdownIt from 'markdown-it';
import { createElement, type ReactNode } from 'react';

export type Token = InstanceType<typeof MarkdownIt.Token>;

const parser = new MarkdownIt({ html: false, linkify: false });

const BLOCK_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'blockquote']);
const INLINE_TAGS = new Set(['em', 'strong', 's']);

/** Only web and mail links are followed; anything else (javascript:, data:, file:) is shown as plain text. */
export function isSafeHref(href: string): boolean {
  try {
    return ['https:', 'http:', 'mailto:'].includes(new URL(href).protocol);
  } catch {
    return false;
  }
}

interface Frame {
  readonly tag: string;
  readonly props: Record<string, string>;
  readonly children: ReactNode[];
  readonly parent: Frame | undefined;
}

const frame = (tag: string, props: Record<string, string>, parent: Frame | undefined): Frame => ({
  tag,
  props,
  children: [],
  parent,
});

/** Closes a frame: its element goes into the parent; a stray close token with no parent is ignored. */
function close(current: Frame, key: string): Frame {
  const parent = current.parent;
  if (parent === undefined) return current;
  parent.children.push(createElement(current.tag, { key, ...current.props }, ...current.children));
  return parent;
}

function openInline(token: Token, current: Frame): Frame {
  const href = String(token.attrGet('href') ?? '');
  if (token.tag === 'a' && isSafeHref(href)) return frame('a', { href, rel: 'noreferrer noopener' }, current);
  return frame(INLINE_TAGS.has(token.tag) ? token.tag : 'span', {}, current);
}

/** The inline tokens of a paragraph as React nodes. */
export function buildInline(tokens: readonly Token[]): ReactNode[] {
  const root = frame('', {}, undefined);
  let current = root;
  tokens.forEach((token, index) => {
    const key = String(index);
    if (token.type === 'text' || token.type === 'image') current.children.push(token.content);
    else if (token.type === 'code_inline') current.children.push(createElement('code', { key }, token.content));
    else if (token.type === 'softbreak') current.children.push(' ');
    else if (token.type === 'hardbreak') current.children.push(createElement('br', { key }));
    else if (token.nesting === 1) current = openInline(token, current);
    else if (token.nesting === -1) current = close(current, key);
  });
  return root.children;
}

/** The block tokens of a document as React nodes. */
export function buildBlocks(tokens: readonly Token[]): ReactNode[] {
  const root = frame('', {}, undefined);
  let current = root;
  tokens.forEach((token, index) => {
    const key = String(index);
    if (token.type === 'inline') current.children.push(...buildInline(token.children ?? []));
    else if (token.type === 'fence' || token.type === 'code_block') {
      current.children.push(createElement('pre', { key }, createElement('code', null, token.content)));
    } else if (token.type === 'hr') current.children.push(createElement('hr', { key }));
    else if (token.nesting === 1) current = frame(BLOCK_TAGS.has(token.tag) ? token.tag : 'div', {}, current);
    else if (token.nesting === -1) current = close(current, key);
  });
  return root.children;
}

/** A markdown preview that cannot run script or load anything: raw HTML is shown as text and links are checked. */
export function Markdown({ source }: { readonly source: string }): ReactNode {
  return <div className="markdown">{buildBlocks(parser.parse(source, {}))}</div>;
}
