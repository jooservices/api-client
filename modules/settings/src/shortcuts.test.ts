import { describe, expect, it } from 'vitest';
import {
  NO_SHORTCUT,
  SETTING_DEFINITIONS,
  SHORTCUT_COMMANDS,
  SHORTCUT_PREFIX,
  bindingOfEvent,
  bindingText,
  commandOfEvent,
  isBindingValue,
  parseBinding,
  problemWith,
  resolveBindings,
  shortcutProblem,
  validateSetting,
  type Binding,
  type KeyEventLike,
} from './index.js';

const key = (init: Partial<KeyEventLike> & { key: string }): KeyEventLike => ({
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...init,
});

const textOf = (bindings: ReadonlyMap<string, Binding>, id: string): string => {
  const binding = bindings.get(id);
  if (binding === undefined) throw new Error(`No binding for ${id}`);
  return bindingText(binding);
};

const parsed = (text: string, mac = false): Binding => {
  const binding = parseBinding(text, mac);
  if (binding === undefined) throw new Error(`Not a binding: ${text}`);
  return binding;
};

describe('the command registry', () => {
  it('Given every command, when listed, then it has a unique id, a label and a shortcut setting', () => {
    const ids = SHORTCUT_COMMANDS.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const command of SHORTCUT_COMMANDS) {
      expect(command.label.length).toBeGreaterThan(0);
      expect(SETTING_DEFINITIONS.some((definition) => definition.key === `${SHORTCUT_PREFIX}${command.id}`)).toBe(true);
    }
  });

  it('Given the defaults of FR-APP-05-5, when resolved for each system, then every one is a valid binding and none overlaps another or a system shortcut', () => {
    for (const mac of [true, false]) {
      const bindings = resolveBindings({}, mac);
      expect(bindings.size).toBe(SHORTCUT_COMMANDS.length);
      for (const [id, binding] of bindings) expect(shortcutProblem(binding, id, bindings, mac)).toBeUndefined();
    }
  });

  it('Given the defaults, when resolved, then the modifier follows the system: Cmd on macOS and Ctrl elsewhere', () => {
    expect(textOf(resolveBindings({}, true), 'sendRequest')).toBe('Cmd+Enter');
    expect(textOf(resolveBindings({}, false), 'sendRequest')).toBe('Ctrl+Enter');
    expect(textOf(resolveBindings({}, false), 'forceCloseTab')).toBe('Ctrl+Alt+W');
    expect(textOf(resolveBindings({}, true), 'openSettings')).toBe('Cmd+,');
  });

  it('Given a user binding written with Mod, when resolved, then Mod follows the system', () => {
    const bindings = resolveBindings({ [`${SHORTCUT_PREFIX}newTab`]: 'Mod+Shift+Y' }, false);
    expect(textOf(bindings, 'newTab')).toBe('Ctrl+Shift+Y');
    expect(textOf(resolveBindings({ [`${SHORTCUT_PREFIX}newTab`]: 'Mod+Shift+Y' }, true), 'newTab')).toBe(
      'Cmd+Shift+Y',
    );
  });
});

describe('bindings', () => {
  it('Given texts, when parsed, then modifiers, named keys, the plus sign and spaces are understood and the rest is refused', () => {
    expect(bindingText(parsed('ctrl+shift+p'))).toBe('Ctrl+Shift+P');
    expect(bindingText(parsed('Option+Command+ArrowLeft'))).toBe('Cmd+Alt+ArrowLeft');
    expect(bindingText(parsed('Ctrl++'))).toBe('Ctrl++');
    expect(bindingText(parsed('Alt+ '))).toBe('Alt+Space');
    expect(bindingText(parsed('f5'))).toBe('F5');
    for (const bad of ['', 'Ctrl+', 'Hyper+K', 'Ctrl+Banana', '+']) {
      if (bad === '+') expect(bindingText(parsed(bad))).toBe('+');
      else expect(parseBinding(bad, false)).toBeUndefined();
    }
  });

  it('Given stored values, when checked, then empty, none and bindings are accepted and other text is refused', () => {
    expect(['', NO_SHORTCUT, 'Ctrl+K', 'Mod+Shift+P'].every(isBindingValue)).toBe(true);
    expect(isBindingValue('whatever')).toBe(false);
  });

  it('Given shortcut settings, when validated, then a binding is stored and anything that is not one is refused', () => {
    expect(validateSetting('shortcut.newTab', 'Ctrl+Alt+T')).toBe('Ctrl+Alt+T');
    expect(validateSetting('shortcut.newTab', NO_SHORTCUT)).toBe(NO_SHORTCUT);
    expect(() => validateSetting('shortcut.newTab', 'not a shortcut')).toThrow('NOT_ALLOWED');
    expect(validateSetting('shortcuts.enabled', false)).toBe(false);
    const definition = SETTING_DEFINITIONS.find((entry) => entry.key === 'shortcut.newTab');
    expect(definition === undefined ? undefined : problemWith(definition, 'x'.repeat(41))).toBe('TOO_LONG');
  });
});

describe('key presses', () => {
  const bindings = resolveBindings({}, false);

  it('Given key presses, when matched, then the bound command runs and unbound or modifier-only presses do nothing', () => {
    expect(commandOfEvent(key({ key: 'Enter', ctrlKey: true }), bindings)).toBe('sendRequest');
    expect(commandOfEvent(key({ key: 'p', ctrlKey: true, shiftKey: true }), bindings)).toBe('openPalette');
    expect(commandOfEvent(key({ key: 'Tab', ctrlKey: true }), bindings)).toBe('nextTab');
    expect(commandOfEvent(key({ key: 'q', ctrlKey: true }), bindings)).toBeUndefined();
    expect(commandOfEvent(key({ key: 'Control', ctrlKey: true }), bindings)).toBeUndefined();
    expect(commandOfEvent(key({ key: 'Dead' }), bindings)).toBeUndefined();
  });

  it('Given Option on macOS, when a letter or digit is pressed, then the physical key is used instead of the special character', () => {
    const pressed = bindingOfEvent(key({ key: '∑', code: 'KeyW', altKey: true, metaKey: true }));
    expect(pressed === undefined ? '' : bindingText(pressed)).toBe('Cmd+Alt+W');
    const digit = bindingOfEvent(key({ key: 'º', code: 'Digit0', ctrlKey: true }));
    expect(digit === undefined ? '' : bindingText(digit)).toBe('Ctrl+0');
  });

  it('Given a user binding or none, when resolved, then it replaces or removes the default', () => {
    const own = resolveBindings(
      { 'shortcut.sendRequest': 'Ctrl+Shift+Enter', 'shortcut.saveRequest': NO_SHORTCUT },
      false,
    );
    expect(commandOfEvent(key({ key: 'Enter', ctrlKey: true, shiftKey: true }), own)).toBe('sendRequest');
    expect(own.has('saveRequest')).toBe(false);
    expect(resolveBindings({ 'shortcut.sendRequest': 7 }, false).has('sendRequest')).toBe(true);
    expect(resolveBindings({ 'shortcut.sendRequest': 'garbage' }, false).has('sendRequest')).toBe(false);
  });
});

describe('what a new combination may be', () => {
  const bindings = resolveBindings({}, false);

  it('Given a combination without a modifier, when checked, then the reason is the missing modifier; Cmd alone only counts on macOS', () => {
    expect(shortcutProblem(parsed('K'), 'search', bindings, false)).toEqual({ kind: 'NEEDS_MODIFIER' });
    expect(shortcutProblem(parsed('Cmd+K'), 'search', bindings, false)).toEqual({ kind: 'NEEDS_MODIFIER' });
    expect(shortcutProblem(parsed('Cmd+K'), 'search', resolveBindings({}, true), true)).toBeUndefined();
    expect(shortcutProblem(parsed('Shift+K'), 'search', bindings, false)).toBeUndefined();
  });

  it('Given a system shortcut, when checked, then it is refused on that system only', () => {
    expect(shortcutProblem(parsed('Alt+F4'), 'search', bindings, false)).toEqual({ kind: 'SYSTEM' });
    expect(shortcutProblem(parsed('Alt+F4'), 'search', bindings, true)).toBeUndefined();
    expect(shortcutProblem(parsed('Cmd+Q'), 'search', resolveBindings({}, true), true)).toEqual({ kind: 'SYSTEM' });
  });

  it('Given a combination another command has, when checked, then the reason names that command; the command itself may keep its own', () => {
    expect(shortcutProblem(parsed('Ctrl+Enter'), 'saveRequest', bindings, false)).toEqual({
      kind: 'IN_USE',
      commandId: 'sendRequest',
    });
    expect(shortcutProblem(parsed('Ctrl+Enter'), 'sendRequest', bindings, false)).toBeUndefined();
  });
});
