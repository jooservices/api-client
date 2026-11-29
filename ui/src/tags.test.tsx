// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TagChip, tagHue } from './index.js';

afterEach(cleanup);

describe('tag colours', () => {
  it('Given the same text in any case, when the hue is asked, then it is the same number between 0 and 359', () => {
    expect(tagHue('Payments')).toBe(tagHue('payments'));
    expect(tagHue('')).toBe(0);
    for (const tag of ['a', 'ops', 'a much longer tag with spaces', 'ünïcode']) {
      const hue = tagHue(tag);
      expect(Number.isInteger(hue) && hue >= 0 && hue < 360).toBe(true);
    }
  });

  it('Given different texts, when the hues are asked, then they differ for at least these two', () => {
    expect(tagHue('payments')).not.toBe(tagHue('ops'));
  });
});

describe('TagChip', () => {
  it('Given a tag, when rendered, then it shows the text with its hue and no remove button', () => {
    render(<TagChip tag="payments" />);
    const chip = screen.getByText('payments');
    expect(chip.getAttribute('data-hue')).toBe(String(tagHue('payments')));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('Given a tag with a remove callback, when its button is clicked, then the callback runs', () => {
    const onRemove = vi.fn();
    render(<TagChip tag="ops" onRemove={onRemove} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag ops' }));
    expect(onRemove).toHaveBeenCalledOnce();
  });
});
