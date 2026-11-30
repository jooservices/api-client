// @vitest-environment jsdom
import { SHORTCUT_COMMANDS } from '@api-client/settings';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SettingValue, SettingValues } from './api.js';
import { ShortcutsTab } from './shortcuts-tab.js';
import type { UseAppSettings } from './use-app-settings.js';

afterEach(cleanup);

interface Stub {
  readonly settings: UseAppSettings;
  readonly update: ReturnType<typeof vi.fn>;
  readonly reset: ReturnType<typeof vi.fn>;
}

function stub(values: SettingValues = {}, status: 'ready' | 'loading' | 'failed' = 'ready'): Stub {
  const update = vi.fn<(key: string, value: SettingValue) => Promise<boolean>>(() => Promise.resolve(true));
  const reset = vi.fn<(tab: string) => Promise<void>>(() => Promise.resolve());
  const state: UseAppSettings['state'] =
    status === 'ready' ? { status, settings: { definitions: [], values }, problem: undefined } : { status };
  return { settings: { state, update, reset }, update, reset };
}

const rowOf = (label: string): HTMLElement => {
  const command = SHORTCUT_COMMANDS.find((entry) => entry.label === label);
  return screen.getByTestId(`shortcut-${String(command?.id)}`);
};

const startEditing = (label: string): HTMLElement => {
  fireEvent.click(within(rowOf(label)).getByRole('button', { name: `Edit the shortcut of ${label}` }));
  return within(rowOf(label)).getByRole('textbox', { name: `New shortcut for ${label}` });
};

describe('the list', () => {
  it('Given Settings > Shortcuts, when it opens, then every command is listed with its shortcut', () => {
    render(<ShortcutsTab settings={stub().settings} mac={false} />);
    expect(screen.getAllByRole('row')).toHaveLength(SHORTCUT_COMMANDS.length + 1);
    expect(within(rowOf('Send request')).getByText('Ctrl+Enter')).toBeTruthy();
    expect(within(rowOf('Command palette')).getByText('Ctrl+Shift+P')).toBeTruthy();
  });

  it('Given macOS, when the list opens, then the main modifier is Cmd', () => {
    render(<ShortcutsTab settings={stub().settings} mac />);
    expect(within(rowOf('Send request')).getByText('Cmd+Enter')).toBeTruthy();
  });

  it('Given a search, when the text is a label or a shortcut, then only the matching commands stay, and a search that matches nothing says so', () => {
    render(<ShortcutsTab settings={stub().settings} mac={false} />);
    const search = screen.getByRole('searchbox', { name: 'Search shortcuts' });
    fireEvent.change(search, { target: { value: 'tab' } });
    const tabRows = screen.getAllByRole('row').length - 1;
    expect(tabRows).toBeGreaterThan(3);
    expect(tabRows).toBeLessThan(SHORTCUT_COMMANDS.length);
    fireEvent.change(search, { target: { value: 'Ctrl+Shift+P' } });
    expect(screen.getAllByRole('row')).toHaveLength(2);
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No shortcut matches the search.')).toBeTruthy();
  });

  it('Given settings that are loading or failed, when the tab shows, then it says so', () => {
    render(<ShortcutsTab settings={stub({}, 'loading').settings} />);
    expect(screen.getByText('Loading shortcuts')).toBeTruthy();
    cleanup();
    render(<ShortcutsTab settings={stub({}, 'failed').settings} />);
    expect(screen.getByText('Shortcuts could not be loaded.')).toBeTruthy();
  });

  it('Given no system given, when the tab shows, then it uses the platform of the window', () => {
    render(<ShortcutsTab settings={stub().settings} />);
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1);
  });
});

describe('a new combination', () => {
  it('Given a combination without a modifier, when it is pressed, then it is refused with the reason for the system', () => {
    render(<ShortcutsTab settings={stub().settings} mac={false} />);
    fireEvent.keyDown(startEditing('Search'), { key: 'k', code: 'KeyK' });
    expect(screen.getByRole('alert').textContent).toBe('Use at least one of Ctrl, Alt or Shift.');
    cleanup();
    render(<ShortcutsTab settings={stub().settings} mac />);
    fireEvent.keyDown(startEditing('Search'), { key: 'k', code: 'KeyK' });
    expect(screen.getByRole('alert').textContent).toBe('Use at least one of Control, Option, Shift or Command.');
  });

  it('Given a system shortcut or one that another command has, when it is pressed, then the reason is shown and nothing is stored', () => {
    const { settings, update } = stub();
    render(<ShortcutsTab settings={settings} mac={false} />);
    fireEvent.keyDown(startEditing('Search'), { key: 'F4', altKey: true });
    expect(screen.getByRole('alert').textContent).toBe('This combination is reserved by the operating system.');
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New shortcut for Search' }), {
      key: 'Enter',
      ctrlKey: true,
    });
    expect(screen.getByRole('alert').textContent).toBe('Already used by Send request.');
    expect(update).not.toHaveBeenCalled();
  });

  it('Given a free combination, when it is pressed, then it is stored under the command and the editor closes', async () => {
    const { settings, update } = stub();
    render(<ShortcutsTab settings={settings} mac={false} />);
    fireEvent.keyDown(startEditing('Send request'), { key: 'Enter', ctrlKey: true, altKey: true });
    await waitFor(() => {
      expect(update).toHaveBeenCalledWith('shortcut.sendRequest', 'Ctrl+Alt+Enter');
    });
    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'New shortcut for Send request' })).toBeNull();
    });
  });

  it('Given only modifiers held, when keys are pressed, then nothing happens; Escape alone cancels the edit', () => {
    const { settings, update } = stub();
    render(<ShortcutsTab settings={settings} mac={false} />);
    const input = startEditing('Search');
    fireEvent.keyDown(input, { key: 'Control', ctrlKey: true });
    expect(screen.getByRole('textbox', { name: 'New shortcut for Search' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'New shortcut for Search' })).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it('Given a reason shown, when another edit starts, then the old reason is gone', () => {
    render(<ShortcutsTab settings={stub().settings} mac={false} />);
    fireEvent.keyDown(startEditing('Search'), { key: 'k', code: 'KeyK' });
    expect(screen.getByRole('alert')).toBeTruthy();
    startEditing('Save');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('remove, reset and restore', () => {
  it('Given a command, when Remove is pressed, then it has no shortcut; a removed one cannot be removed again', () => {
    const { settings, update } = stub({ 'shortcut.search': 'none' });
    render(<ShortcutsTab settings={settings} mac={false} />);
    fireEvent.click(within(rowOf('Save')).getByRole('button', { name: 'Remove the shortcut of Save' }));
    expect(update).toHaveBeenCalledWith('shortcut.saveRequest', 'none');
    expect(
      within(rowOf('Search')).getByRole<HTMLButtonElement>('button', { name: 'Remove the shortcut of Search' })
        .disabled,
    ).toBe(true);
    expect(within(rowOf('Search')).getByText('Not set')).toBeTruthy();
  });

  it('Given a changed shortcut, when Reset is pressed, then the default returns; an unchanged one has nothing to reset', () => {
    const { settings, update } = stub({ 'shortcut.saveRequest': 'Ctrl+Alt+S' });
    render(<ShortcutsTab settings={settings} mac={false} />);
    expect(
      within(rowOf('Send request')).getByRole<HTMLButtonElement>('button', {
        name: 'Reset the shortcut of Send request',
      }).disabled,
    ).toBe(true);
    fireEvent.click(within(rowOf('Save')).getByRole('button', { name: 'Reset the shortcut of Save' }));
    expect(update).toHaveBeenCalledWith('shortcut.saveRequest', '');
  });

  it('Given Restore Defaults, when it is pressed, then the shortcuts tab is reset', async () => {
    const { settings, reset } = stub({ 'shortcut.saveRequest': 'Ctrl+Alt+S' });
    render(<ShortcutsTab settings={settings} mac={false} />);
    startEditing('Search');
    fireEvent.click(screen.getByRole('button', { name: 'Restore Defaults' }));
    await waitFor(() => {
      expect(reset).toHaveBeenCalledWith('shortcuts');
    });
    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'New shortcut for Search' })).toBeNull();
    });
  });

  it('Given the global toggle, when it is switched, then the setting changes', () => {
    const { settings, update } = stub({ 'shortcuts.enabled': false });
    render(<ShortcutsTab settings={settings} mac={false} />);
    const toggle = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Keyboard shortcuts are on' });
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    expect(update).toHaveBeenCalledWith('shortcuts.enabled', true);
  });
});
