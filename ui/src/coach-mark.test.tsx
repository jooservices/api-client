// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoachMark } from './index.js';

afterEach(cleanup);

describe('coach mark', () => {
  it('Given a mark, when it is shown, then it says its message and the button dismisses it', () => {
    const onDismiss = vi.fn();
    render(<CoachMark message="Tip: press Ctrl+K." dismissLabel="Got it" onDismiss={onDismiss} />);
    expect(screen.getByRole('note').textContent).toContain('Tip: press Ctrl+K.');
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
