// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChangelogApi } from '../features/changelog/api.js';
import type { ConsoleApi } from '../features/console/api.js';
import type { CookiesApi } from '../features/cookies/api.js';
import { footerCommands } from './footer-commands.js';
import { FooterItems } from './footer-items.js';
import { defaultShortcuts } from './use-shortcuts.js';
import { MainWindow } from './main-window.js';

afterEach(cleanup);

const handler = (pressed = false): { pressed: boolean; run: () => void } => ({ pressed, run: vi.fn() });

const requestConsole: ConsoleApi = {
  list: () => Promise.resolve({ views: [], dropped: 0 }),
  raw: () => Promise.resolve(undefined),
  clear: () => Promise.resolve(),
};

const changelog: ChangelogApi = {
  list: () => Promise.resolve({ ok: true, value: { entries: [] } }),
  revert: () => Promise.resolve({ ok: true, value: {} }),
  trash: () => Promise.resolve({ ok: true, value: { items: [], retentionDays: 30 } }),
  recover: () => Promise.resolve({ ok: true, value: { id: 'x' } }),
  deleteForever: () => Promise.resolve({ ok: true, value: {} }),
};

const cookies: CookiesApi = {
  list: () => Promise.resolve({ domains: [], allowed: [] }),
  save: () => Promise.resolve({ ok: false, problem: 'NO_NAME' }),
  remove: () => Promise.resolve(false),
  removeDomain: () => Promise.resolve(0),
  allow: () => Promise.resolve({ ok: true, value: [] }),
};

const trash = { api: changelog, workspaceId: 'w1', refreshOn: 0, onRecovered: () => undefined };

describe('footer commands', () => {
  it('Given handlers for some items, when the commands are built, then only those exist, in catalogue order', () => {
    const ids = footerCommands({ trash: handler(), console: handler() }).map((command) => command.id);
    expect(ids).toEqual(['console', 'trash']);
  });

  it('Given no handler at all, when the commands are built, then every item is hidden', () => {
    expect(footerCommands({})).toEqual([]);
  });

  it('Given every item has a handler, when the commands are built, then the footer and the Tools menu hold the planned items', () => {
    const all = footerCommands(
      Object.fromEntries(
        [
          'console',
          'runner',
          'vault',
          'cookies',
          'globals',
          'capture-traffic',
          'find-and-replace',
          'terminal',
          'trash',
          'troubleshooting',
        ].map((id) => [id, handler()]),
      ),
    );
    expect(all.filter((c) => c.placement === 'footer').map((c) => c.title)).toEqual([
      'Console',
      'Runner',
      'Vault',
      'Cookies',
    ]);
    expect(all.filter((c) => c.placement === 'tools').map((c) => c.title)).toEqual([
      'Globals',
      'Capture traffic',
      'Find and replace',
      'Terminal',
      'Trash',
      'Troubleshooting',
    ]);
  });
});

describe('footer items', () => {
  it('Given a footer item and a tool, when rendered, then the item is a toggle button and the tool is in the Tools menu', () => {
    const console_ = handler(true);
    const trash_ = handler();
    render(<FooterItems commands={footerCommands({ console: console_, trash: trash_ })} />);
    const button = screen.getByRole('button', { name: 'Console' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(console_.run).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Trash' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Trash']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Trash' }));
    expect(trash_.run).toHaveBeenCalledOnce();
  });

  it('Given no tool, when rendered, then there is no Tools menu', () => {
    render(<FooterItems commands={footerCommands({ console: handler() })} />);
    expect(screen.queryByRole('button', { name: 'Tools' })).toBeNull();
  });
});

describe('footer and command palette in the window', () => {
  const press = (init: KeyboardEventInit): void => {
    fireEvent.keyDown(window, init);
  };

  it('Given a window with a console and a trash, when rendered, then the footer has Console and Tools and items of epics not delivered are hidden', () => {
    render(<MainWindow banner={null} requestConsole={requestConsole} trash={trash} />);
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('button', { name: 'Console' })).toBeTruthy();
    for (const hidden of ['Runner', 'Vault', 'Cookies']) {
      expect(footer.queryByRole('button', { name: hidden })).toBeNull();
    }
    fireEvent.click(footer.getByRole('button', { name: 'Tools' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Trash']);
  });

  it('Given a window with cookies, when the Cookies button is pressed, then Manage Cookies opens and Close closes it', async () => {
    render(<MainWindow banner={null} cookies={{ api: cookies, workspaceId: 'w1' }} />);
    fireEvent.click(within(screen.getByRole('contentinfo')).getByRole('button', { name: 'Cookies' }));
    expect(await screen.findByRole('dialog', { name: 'Manage Cookies' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Manage Cookies' })).toBeNull();
  });

  it('Given the command palette, when it is opened with Ctrl+Shift+P, then every footer item is listed and the chosen one runs', async () => {
    render(<MainWindow banner={null} requestConsole={requestConsole} trash={trash} />);
    press({ key: 'P', ctrlKey: true, shiftKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    const listed = within(dialog)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(listed).toContain('New tabCtrl+T');
    expect(listed).toContain('Command paletteCtrl+Shift+P');
    expect(listed).toContain('Toggle consoleCtrl+Alt+C');
    expect(listed).toContain('Trash');
    expect(listed.filter((text) => text.startsWith('Console'))).toEqual([]);
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Search commands' }), {
      target: { value: 'trash' },
    });
    fireEvent.keyDown(within(dialog).getByRole('textbox', { name: 'Search commands' }), { key: 'Enter' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(await screen.findByRole('region', { name: 'Trash' })).toBeTruthy();
  });

  it('Given the command palette, when Escape is pressed, then it closes without running anything', async () => {
    render(<MainWindow banner={null} requestConsole={requestConsole} shortcuts={defaultShortcuts(true)} />);
    press({ key: 'p', metaKey: true, shiftKey: true });
    fireEvent.keyDown(await screen.findByRole('textbox', { name: 'Search commands' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Console' })).toBeNull();
  });

  it('Given a header chip, when the window renders, then the chip is shown in the header', () => {
    render(<MainWindow banner={null} chip={<span>CHIP</span>} />);
    expect(within(screen.getByRole('banner')).getByText('CHIP')).toBeTruthy();
  });
});
