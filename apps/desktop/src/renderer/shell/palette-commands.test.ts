import { resolveBindings } from '@api-client/settings';
import { describe, expect, it, vi } from 'vitest';
import { footerCommands } from './footer-commands.js';
import { paletteCommands, shortcutHints } from './palette-commands.js';

const handler = (): { pressed: boolean; run: () => void } => ({ pressed: false, run: vi.fn() });

describe('the commands of the palette', () => {
  const footer = footerCommands({
    console: handler(),
    settings: handler(),
    'find-and-replace': handler(),
    trash: handler(),
  });

  it('Given the actions of the window, when listed, then each command that can run shows its shortcut and the footer items that repeat one are left out', () => {
    const actions = { newTab: vi.fn(), toggleConsole: vi.fn(), openSettings: vi.fn(), findAndReplace: vi.fn() };
    const listed = paletteCommands(actions, resolveBindings({}, false), footer);
    expect(listed.map((command) => [command.id, command.title, command.shortcut])).toEqual([
      ['newTab', 'New tab', 'Ctrl+T'],
      ['findAndReplace', 'Find and replace', 'Ctrl+Shift+F'],
      ['openSettings', 'Settings', 'Ctrl+,'],
      ['toggleConsole', 'Toggle console', 'Ctrl+Alt+C'],
      ['trash', 'Trash', undefined],
    ]);
    listed[0]?.run();
    expect(actions.newTab).toHaveBeenCalledOnce();
  });

  it('Given actions that are missing, when listed, then the footer item stands in for the command and a command without a binding has no shortcut', () => {
    const bindings = resolveBindings({ 'shortcut.newTab': 'none' }, true);
    const listed = paletteCommands({ newTab: vi.fn(), sendRequest: undefined }, bindings, footer);
    expect(listed.map((command) => [command.title, command.shortcut])).toEqual([
      ['New tab', undefined],
      ['Console', undefined],
      ['Find and replace', undefined],
      ['Trash', undefined],
      ['Settings', undefined],
    ]);
  });
});

describe('the shortcut hints of the buttons', () => {
  it('Given shortcuts that are on, when the hints are built, then each command shows the shortcut the user has now', () => {
    const hints = shortcutHints(true, resolveBindings({ 'shortcut.saveRequest': 'Ctrl+Alt+S' }, false));
    expect(hints.get('saveRequest')).toBe('Ctrl+Alt+S');
    expect(hints.get('sendRequest')).toBe('Ctrl+Enter');
  });

  it('Given shortcuts that are off, when the hints are built, then no button shows one', () => {
    expect(shortcutHints(false, resolveBindings({}, false)).size).toBe(0);
  });
});
