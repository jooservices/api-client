// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_DURATION_MS, Toast } from './index.js';

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('Given a toast, when it shows, then the message and the action are in a status', () => {
    render(<Toast message='Deleted "A".' actionLabel="Undo" onAction={() => undefined} onDismiss={() => undefined} />);
    expect(screen.getByRole('status').textContent).toContain('Deleted "A".');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
  });

  it('Given the action, when it is clicked, then onAction runs', () => {
    const onAction = vi.fn();
    render(<Toast message="m" actionLabel="Undo" onAction={onAction} onDismiss={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('Given no action, when 8 seconds pass, then onDismiss runs once and not before', () => {
    const onDismiss = vi.fn();
    render(<Toast message="m" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} />);
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(TOAST_DURATION_MS).toBe(8000);
  });

  it('Given a new message before the time is over, when it arrives, then the time starts again', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(
      <Toast message="one" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} durationMs={100} />,
    );
    act(() => {
      vi.advanceTimersByTime(90);
    });
    rerender(
      <Toast message="two" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} durationMs={100} />,
    );
    act(() => {
      vi.advanceTimersByTime(90);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('Given the owner re-renders with a new callback, when time passes, then the time is not restarted and the new callback runs', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Toast message="m" actionLabel="Undo" onAction={() => undefined} onDismiss={first} />);
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1000);
    });
    rerender(<Toast message="m" actionLabel="Undo" onAction={() => undefined} onDismiss={second} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it('Given the toast is removed, when time passes, then onDismiss does not run', () => {
    const onDismiss = vi.fn();
    const { unmount } = render(
      <Toast message="m" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} />,
    );
    unmount();
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS * 2);
    });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
