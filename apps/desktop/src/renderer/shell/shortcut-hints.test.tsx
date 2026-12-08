// @vitest-environment jsdom
import { resolveBindings } from '@api-client/settings';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShortcutHintsProvider } from '@api-client/ui';
import { footerCommands } from './footer-commands.js';
import { FooterItems } from './footer-items.js';
import { MainWindow } from './main-window.js';
import { shortcutHints } from './palette-commands.js';
import { defaultShortcuts } from './use-shortcuts.js';

afterEach(cleanup);

const title = (name: string | RegExp): string | null => screen.getByRole('button', { name }).getAttribute('title');

describe('the shortcut shown in the tooltip of a button', () => {
  it('Given the default shortcuts, when the buttons are hovered, then each tooltip names the shortcut of its command', () => {
    render(<MainWindow banner={null} shortcuts={defaultShortcuts(false)} />);
    expect(title('Send')).toBe('Send (Ctrl+Enter)');
    expect(title('New tab')).toBe('New tab (Ctrl+T)');
    expect(title(/sidebar/i)).toBe('Toggle the sidebar (Ctrl+\\)');
    expect(screen.getByRole('searchbox', { name: 'Search' }).getAttribute('title')).toBe('Search (Ctrl+K)');
  });

  it('Given a shortcut the user changed, when the buttons are hovered, then the tooltip shows the new one', () => {
    const config = { enabled: true, bindings: resolveBindings({ 'shortcut.newTab': 'Ctrl+Alt+T' }, false) };
    render(<MainWindow banner={null} shortcuts={config} />);
    expect(title('New tab')).toBe('New tab (Ctrl+Alt+T)');
  });

  it('Given shortcuts that are turned off, when the buttons are hovered, then no tooltip shows a shortcut', () => {
    render(<MainWindow banner={null} shortcuts={{ enabled: false, bindings: resolveBindings({}, false) }} />);
    expect(title('Send')).toBeNull();
    expect(title('New tab')).toBeNull();
  });

  it('Given the footer buttons, when they are hovered, then each tooltip names the shortcut of the command it runs', () => {
    const run = (): { pressed: boolean; run: () => void } => ({ pressed: false, run: vi.fn() });
    const hints = shortcutHints(true, resolveBindings({}, false));
    render(
      <ShortcutHintsProvider hints={hints}>
        <FooterItems commands={footerCommands({ console: run(), runner: run(), trash: run() })} />
      </ShortcutHintsProvider>,
    );
    expect(title('Console')).toBe('Console (Ctrl+Alt+C)');
    expect(title('Runner')).toBeNull();
  });
});

describe('the first-start coach mark', () => {
  const coach = (visible: boolean, dismiss = vi.fn()): { visible: boolean; dismiss: () => void } => ({
    visible,
    dismiss,
  });

  it('Given a first start, when the window opens, then a coach mark points to the search shortcut and dismisses on request', () => {
    const dismiss = vi.fn();
    render(<MainWindow banner={null} shortcuts={defaultShortcuts(false)} coach={coach(true, dismiss)} />);
    expect(screen.getByRole('note').textContent).toContain('Tip: press Ctrl+K to search everything.');
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(dismiss).toHaveBeenCalledOnce();
  });

  it('Given a mark that was dismissed, when the window opens, then it is not shown', () => {
    render(<MainWindow banner={null} shortcuts={defaultShortcuts(false)} coach={coach(false)} />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('Given shortcuts that are turned off, when the window opens, then there is no shortcut to point to and no mark', () => {
    render(
      <MainWindow
        banner={null}
        shortcuts={{ enabled: false, bindings: resolveBindings({}, false) }}
        coach={coach(true)}
      />,
    );
    expect(screen.queryByRole('note')).toBeNull();
  });
});
