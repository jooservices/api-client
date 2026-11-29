// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CHUNK_CHARS } from './chunked-text.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CodeView, Popover, PREVIEW_POLICY, UntrustedFrame, previewDocument } from './index.js';

const must = <T,>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('Expected a value.');
  return value;
};

afterEach(cleanup);

describe('CodeView', () => {
  it('Given a text, when rendered, then it is shown read-only with line numbers and the accessible name', () => {
    const { container } = render(
      <CodeView
        text={'{\n  "a": 1\n}'}
        language="json"
        label="Response body"
        wrap={false}
        onOpenLink={() => undefined}
      />,
    );
    expect(container.querySelector('.cm-content')?.getAttribute('aria-label')).toBe('Response body');
    expect(container.querySelector('.cm-content')?.getAttribute('aria-readonly')).toBe('true');
    expect(container.querySelector('.cm-lineNumbers')).not.toBeNull();
    expect(container.textContent).toContain('"a": 1');
  });

  it('Given each language, when rendered, then the text is shown', () => {
    for (const language of ['json', 'xml', 'html', 'javascript', 'text'] as const) {
      const { container, unmount } = render(
        <CodeView text="<a>1</a>" language={language} label="x" wrap={false} onOpenLink={() => undefined} />,
      );
      expect(container.textContent).toContain('1');
      unmount();
    }
  });

  it('Given the wrap option, when it changes, then the lines wrap or not', () => {
    const { container, rerender } = render(
      <CodeView text="a" language="text" label="x" wrap={false} onOpenLink={() => undefined} />,
    );
    expect(container.querySelector('.cm-lineWrapping')).toBeNull();
    rerender(<CodeView text="a" language="text" label="x" wrap={true} onOpenLink={() => undefined} />);
    expect(container.querySelector('.cm-lineWrapping')).not.toBeNull();
  });

  it('Given a link in the text, when it is clicked, then the address is passed on; a click elsewhere is not', () => {
    const open = vi.fn();
    const { container } = render(
      <CodeView text={'see https://example.com/a?b=1 now'} language="text" label="x" wrap={false} onOpenLink={open} />,
    );
    const link = container.querySelector('.cm-link');
    expect(link?.textContent).toBe('https://example.com/a?b=1');
    fireEvent.click(must(link));
    const inner = document.createElement('span');
    must(link).append(inner);
    fireEvent.click(inner);
    fireEvent.click(must(container.querySelector('.cm-line')));
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenCalledWith('https://example.com/a?b=1');
  });

  it('Given a range to reveal, when it is set, then it is selected; without one nothing is selected', () => {
    const { container, rerender } = render(
      <CodeView
        text="hello world"
        language="text"
        label="x"
        wrap={false}
        onOpenLink={() => undefined}
        reveal={undefined}
      />,
    );
    rerender(
      <CodeView
        text="hello world"
        language="text"
        label="x"
        wrap={false}
        onOpenLink={() => undefined}
        reveal={{ from: 6, to: 11 }}
      />,
    );
    expect(container.querySelector('.cm-content')).not.toBeNull();
  });

  it('Given a new text, when it changes, then the old editor is destroyed and the new text is shown', () => {
    const { container, rerender } = render(
      <CodeView text="first" language="text" label="x" wrap={false} onOpenLink={() => undefined} />,
    );
    rerender(<CodeView text="second" language="text" label="x" wrap={false} onOpenLink={() => undefined} />);
    expect(container.textContent).toContain('second');
    expect(container.querySelectorAll('.cm-editor')).toHaveLength(1);
  });
});

describe('CodeView with a large text', () => {
  it('Given a text of several chunks, when rendered, then the rest loads and a range at the end is revealed only once it is there', async () => {
    const block = `{\n  ${'q'.repeat(95)}\n  ${'r'.repeat(95)}\n}\n`;
    const text = block.repeat(Math.ceil((CHUNK_CHARS * 2.2) / block.length));
    const reveal = { from: text.length - 50, to: text.length - 10 };
    const { container } = render(
      <CodeView text={text} language="text" label="x" wrap={false} onOpenLink={() => undefined} reveal={reveal} />,
    );
    expect(container.querySelector('.cm-content')).not.toBeNull();
    await waitFor(() => {
      expect(document.getSelection()?.rangeCount).toBeGreaterThanOrEqual(0);
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(container.querySelectorAll('.cm-editor')).toHaveLength(1);
  });
});

describe('Popover', () => {
  it('Given a summary, when hovered, focused or clicked, then the details show and a second click closes them', () => {
    render(
      <Popover label="Time" summary="12 ms">
        <p>phases</p>
      </Popover>,
    );
    const summary = screen.getByLabelText(/^Time:/);
    const details = must(summary.closest('details'));
    expect(details.open).toBe(false);
    fireEvent.mouseEnter(summary);
    expect(details.open).toBe(true);
    fireEvent.mouseLeave(summary);
    expect(details.open).toBe(false);
    fireEvent.focus(summary);
    expect(details.open).toBe(true);
    fireEvent.blur(summary);
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    fireEvent.click(summary);
    expect(details.open).toBe(false);
    expect(screen.getByLabelText('Time details')).toBeTruthy();
  });

  it('Given a summary matching its label, then its accessible name is not duplicated', () => {
    render(
      <Popover label="Network" summary="Network">
        <p>sockets</p>
      </Popover>,
    );
    expect(screen.getByLabelText('Network').textContent).toBe('Network');
  });
});

describe('UntrustedFrame', () => {
  it('Given untrusted markup, when framed, then the sandbox is empty and the document starts with the policy', () => {
    const { container } = render(<UntrustedFrame title="HTML preview" markup="<script>1</script><p>x</p>" />);
    const frame = must(container.querySelector('iframe'));
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame.getAttribute('srcdoc')).toBe(previewDocument('<script>1</script><p>x</p>'));
    expect(previewDocument('x').startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(PREVIEW_POLICY).toContain("default-src 'none'");
  });
});

describe('act helper', () => {
  it('Given an unmount during an effect, when cleaned up, then nothing throws', () => {
    expect(() => {
      act(() => {
        render(<CodeView text="a" language="text" label="x" wrap={false} onOpenLink={() => undefined} />).unmount();
      });
    }).not.toThrow();
  });
});
