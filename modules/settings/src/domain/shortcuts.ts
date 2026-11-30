/** One user action that can have a keyboard shortcut. Menus, the palette and the shortcuts all read this list. */
export interface ShortcutCommand {
  readonly id: string;
  readonly label: string;
  /** The default binding: `Mod` is Cmd on macOS and Ctrl elsewhere. A command may have none. */
  readonly default?: string | undefined;
}

/** The commands of BR FR-APP-05-5, in the order the Shortcuts tab lists them. */
export const SHORTCUT_COMMANDS: readonly ShortcutCommand[] = [
  { id: 'newTab', label: 'New tab', default: 'Mod+T' },
  { id: 'closeTab', label: 'Close tab', default: 'Mod+W' },
  { id: 'forceCloseTab', label: 'Force close tab', default: 'Mod+Alt+W' },
  { id: 'reopenClosedTab', label: 'Reopen closed tab', default: 'Mod+Shift+T' },
  { id: 'nextTab', label: 'Next tab', default: 'Ctrl+Tab' },
  { id: 'previousTab', label: 'Previous tab', default: 'Ctrl+Shift+Tab' },
  { id: 'sendRequest', label: 'Send request', default: 'Mod+Enter' },
  { id: 'saveRequest', label: 'Save', default: 'Mod+S' },
  { id: 'saveRequestAs', label: 'Save as', default: 'Mod+Shift+S' },
  { id: 'search', label: 'Search', default: 'Mod+K' },
  { id: 'openPalette', label: 'Command palette', default: 'Mod+Shift+P' },
  { id: 'searchTabs', label: 'Search tabs', default: 'Mod+Shift+A' },
  { id: 'findAndReplace', label: 'Find and replace', default: 'Mod+Shift+F' },
  { id: 'openSettings', label: 'Settings', default: 'Mod+,' },
  { id: 'toggleSidebar', label: 'Toggle sidebar', default: 'Mod+\\' },
  { id: 'toggleConsole', label: 'Toggle console', default: 'Mod+Alt+C' },
  { id: 'zoomIn', label: 'Zoom in', default: 'Mod+=' },
  { id: 'zoomOut', label: 'Zoom out', default: 'Mod+-' },
  { id: 'zoomReset', label: 'Reset zoom', default: 'Mod+0' },
  { id: 'importData', label: 'Import', default: 'Mod+O' },
  { id: 'newCollection', label: 'New collection', default: 'Mod+Alt+N' },
];

/** Settings keys are `shortcut.<command id>`: empty means the default, `none` means no shortcut, else a binding. */
export const SHORTCUT_PREFIX = 'shortcut.';
export const NO_SHORTCUT = 'none';

/** A key combination with every modifier spelled out. */
export interface Binding {
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  readonly key: string;
}

const NAMED_KEYS = new Set([
  'Enter',
  'Tab',
  'Space',
  'Escape',
  'Backspace',
  'Delete',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  ...Array.from({ length: 12 }, (_, index) => `F${String(index + 1)}`),
]);

type Modifier = 'ctrl' | 'meta' | 'alt' | 'shift';

const MODIFIER_NAMES: Readonly<Record<string, Modifier | 'mod'>> = {
  ctrl: 'ctrl',
  control: 'ctrl',
  cmd: 'meta',
  command: 'meta',
  meta: 'meta',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  mod: 'mod',
};

const MODIFIER_ORDER: readonly Modifier[] = ['ctrl', 'meta', 'alt', 'shift'];
const MODIFIER_LABELS: Readonly<Record<Modifier, string>> = { ctrl: 'Ctrl', meta: 'Cmd', alt: 'Alt', shift: 'Shift' };

/** The key part of a binding: one printable character (letters upper case) or a named key; else undefined. */
function normaliseKey(part: string): string | undefined {
  if (part.length === 1) return part === ' ' ? 'Space' : part.toUpperCase();
  return [...NAMED_KEYS].find((name) => name.toLowerCase() === part.toLowerCase());
}

/** Splits `Ctrl+Shift+P`, and `Ctrl++` whose key is the plus sign, into modifier names and a key. */
function splitText(text: string): { readonly mods: readonly string[]; readonly key: string } {
  const plusKey = text.endsWith('++') || text === '+';
  const parts = (plusKey ? text.slice(0, -1) : text).split('+');
  const key = plusKey ? '+' : String(parts.pop());
  return { mods: parts.filter((part) => part !== ''), key };
}

/** The binding of a text such as `Mod+Shift+P`; `mac` says what `Mod` means. Undefined when the text is not a binding. */
export function parseBinding(text: string, mac: boolean): Binding | undefined {
  const split = splitText(text);
  const key = normaliseKey(split.key);
  if (key === undefined) return undefined;
  const flags = { ctrl: false, meta: false, alt: false, shift: false };
  for (const name of split.mods) {
    const modifier = MODIFIER_NAMES[name.toLowerCase()];
    if (modifier === undefined) return undefined;
    if (modifier === 'mod') flags[mac ? 'meta' : 'ctrl'] = true;
    else flags[modifier] = true;
  }
  return { ...flags, key };
}

/** The text a binding is stored and shown as: `Ctrl+Cmd+Alt+Shift+Key`, only the modifiers that are on. */
export function bindingText(binding: Binding): string {
  return [...MODIFIER_ORDER.filter((name) => binding[name]).map((name) => MODIFIER_LABELS[name]), binding.key].join(
    '+',
  );
}

/** Whether a stored value is acceptable: empty (default), `none`, or a binding. */
export function isBindingValue(value: string): boolean {
  return value === '' || value === NO_SHORTCUT || parseBinding(value, false) !== undefined;
}

/** The binding of every command: the user's own, the default of the operating system, or none. */
export function resolveBindings(values: Readonly<Record<string, unknown>>, mac: boolean): ReadonlyMap<string, Binding> {
  const bindings = new Map<string, Binding>();
  for (const command of SHORTCUT_COMMANDS) {
    const stored = values[`${SHORTCUT_PREFIX}${command.id}`];
    const own = typeof stored === 'string' ? stored : '';
    const text = own === '' ? command.default : own;
    const binding = text === undefined || text === NO_SHORTCUT ? undefined : parseBinding(text, mac);
    if (binding !== undefined) bindings.set(command.id, binding);
  }
  return bindings;
}

export interface KeyEventLike {
  readonly key: string;
  readonly code?: string | undefined;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

const MODIFIER_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift', 'AltGraph', 'OS']);

/** The key of a key press; letters and digits come from the physical key so Option on macOS does not change them. */
function pressedKey(event: KeyEventLike): string | undefined {
  const code = event.code ?? '';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return MODIFIER_KEYS.has(event.key) ? undefined : normaliseKey(event.key);
}

/** The binding a key press makes; undefined while only modifiers are held or for a key that cannot be bound. */
export function bindingOfEvent(event: KeyEventLike): Binding | undefined {
  const key = pressedKey(event);
  if (key === undefined) return undefined;
  return { ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey, shift: event.shiftKey, key };
}

function same(a: Binding, b: Binding): boolean {
  return a.ctrl === b.ctrl && a.meta === b.meta && a.alt === b.alt && a.shift === b.shift && a.key === b.key;
}

/** The command a key press runs, if one of the bindings matches it. */
export function commandOfEvent(event: KeyEventLike, bindings: ReadonlyMap<string, Binding>): string | undefined {
  const pressed = bindingOfEvent(event);
  if (pressed === undefined) return undefined;
  return [...bindings].find(([, binding]) => same(binding, pressed))?.[0];
}

export type ShortcutProblem =
  | { readonly kind: 'NEEDS_MODIFIER' }
  | { readonly kind: 'SYSTEM' }
  | { readonly kind: 'IN_USE'; readonly commandId: string };

const SYSTEM_SHORTCUTS: Readonly<Record<'mac' | 'other', readonly string[]>> = {
  mac: ['Cmd+Q', 'Cmd+H', 'Cmd+M', 'Cmd+Space', 'Cmd+Tab', 'Cmd+Shift+3', 'Cmd+Shift+4', 'Cmd+Shift+5', 'Ctrl+Cmd+Q'],
  other: ['Alt+F4', 'Alt+Tab', 'Alt+Escape', 'Alt+Space', 'Ctrl+Escape', 'Ctrl+Alt+Delete', 'Ctrl+Shift+Escape'],
};

/**
 * Why a binding cannot be given to a command, or undefined when it can. macOS needs Ctrl, Alt, Shift or Cmd; Windows
 * and Linux need Ctrl, Alt or Shift.
 */
export function shortcutProblem(
  candidate: Binding,
  commandId: string,
  bindings: ReadonlyMap<string, Binding>,
  mac: boolean,
): ShortcutProblem | undefined {
  if (!(candidate.ctrl || candidate.alt || candidate.shift || (mac && candidate.meta))) {
    return { kind: 'NEEDS_MODIFIER' };
  }
  const text = bindingText(candidate).toLowerCase();
  if (SYSTEM_SHORTCUTS[mac ? 'mac' : 'other'].some((system) => system.toLowerCase() === text)) {
    return { kind: 'SYSTEM' };
  }
  const user = [...bindings].find(([id, binding]) => id !== commandId && same(binding, candidate));
  return user === undefined ? undefined : { kind: 'IN_USE', commandId: user[0] };
}
