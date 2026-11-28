// @vitest-environment jsdom
import { render } from '@testing-library/react';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { Markdown, buildBlocks, buildInline, isSafeHref } from './markdown.js';

const html = (source: string): string => render(<Markdown source={source} />).container.innerHTML;
const parser = new MarkdownIt();

describe('Markdown', () => {
  it('Given headings, paragraphs, emphasis, code and lists, when rendered, then they become the matching elements', () => {
    const out = html(
      '# Title\n\nSome *em* and **strong** and ~~gone~~ and `code`.\n\n- one\n- two\n\n1. first\n\n> quote\n\n---\n',
    );
    expect(out).toContain('<h1>Title</h1>');
    expect(out).toContain('<em>em</em>');
    expect(out).toContain('<strong>strong</strong>');
    expect(out).toContain('<code>code</code>');
    expect(out).toContain('<ul><li>');
    expect(out).toContain('<ol><li>');
    expect(out).toContain('<blockquote>');
    expect(out).toContain('<hr>');
  });

  it('Given a fenced block and an indented block, when rendered, then each is a pre with code', () => {
    expect(html('```\nlet a = 1;\n```')).toContain('<pre><code>let a = 1;\n</code></pre>');
    expect(html('    indented')).toContain('<pre><code>indented\n</code></pre>');
  });

  it('Given breaks, when rendered, then a hard break is a br and a soft break is a space', () => {
    expect(html('a  \nb')).toContain('<br>');
    expect(html('a\nb')).toContain('a b');
  });

  it('Given safe and unsafe links, when rendered, then only web and mail links are anchors with a safe rel', () => {
    const safe = html('[x](https://example.com) [m](mailto:a@b.co)');
    expect(safe).toContain('<a href="https://example.com" rel="noreferrer noopener">x</a>');
    expect(safe).toContain('href="mailto:a@b.co"');
    const unsafe = html('[bad](javascript:alert(1)) [file](file:///etc/passwd) [rel](/relative)');
    expect(unsafe).not.toContain('<a');
    expect(unsafe).toContain('bad');
  });

  it('Given raw html and images, when rendered, then the html is shown as text, no element is created from it and an image becomes its text', () => {
    const out = html('<script>alert(1)</script>\n\n<b>bold</b> ![alt text](http://x/y.png)');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<b>');
    expect(out).toContain('&lt;script&gt;');
    expect(out).toContain('alt text');
    expect(out).not.toContain('<img');
  });

  it('Given a table, when rendered, then the unknown block tags are plain containers and the text stays', () => {
    const out = html('| a | b |\n|---|---|\n| 1 | 2 |');
    expect(out).not.toContain('<table');
    expect(out).toContain('1');
  });
});

describe('token builders', () => {
  it('Given a link scheme check, when called, then only http, https and mailto pass and bad urls do not throw', () => {
    expect(['http://a', 'https://a', 'mailto:a@b.co'].every(isSafeHref)).toBe(true);
    expect(['ftp://a', 'javascript:1', 'nope'].some(isSafeHref)).toBe(false);
  });

  it('Given an inline token without children and stray close tokens, when built, then nothing is added and nothing throws', () => {
    const tokens = parser.parse('x', {});
    const inlineToken = tokens[1];
    if (inlineToken === undefined) throw new Error('No inline token.');
    inlineToken.children = null;
    expect(buildBlocks(tokens)).toHaveLength(1);
    const close = new MarkdownIt.Token('paragraph_close', 'p', -1);
    expect(buildBlocks([close])).toEqual([]);
    expect(buildInline([new MarkdownIt.Token('em_close', 'em', -1)])).toEqual([]);
    expect(buildInline([new MarkdownIt.Token('other', '', 0)])).toEqual([]);
    expect(buildBlocks([new MarkdownIt.Token('other', '', 0)])).toEqual([]);
  });
});
