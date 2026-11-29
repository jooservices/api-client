export type TabCommand =
  | 'newTab'
  | 'closeTab'
  | 'forceCloseTab'
  | 'reopenClosedTab'
  | 'searchTabs'
  | 'sendRequest'
  | 'saveRequest'
  | 'openPalette';

export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

type Resolver = (event: KeyLike) => TabCommand | undefined;

const RESOLVERS: Readonly<Record<string, Resolver>> = {
  enter: () => 'sendRequest',
  s: (event) => (event.altKey || event.shiftKey ? undefined : 'saveRequest'),
  t: (event) => (event.shiftKey ? 'reopenClosedTab' : 'newTab'),
  w: (event) => (event.altKey ? 'forceCloseTab' : 'closeTab'),
  a: (event) => (event.shiftKey ? 'searchTabs' : undefined),
  p: (event) => (event.shiftKey && !event.altKey ? 'openPalette' : undefined),
};

/** The tab command for a key press (Ctrl on Windows and Linux, Cmd on macOS), if there is one. */
export function tabCommand(event: KeyLike): TabCommand | undefined {
  if (!event.ctrlKey && !event.metaKey) return undefined;
  return RESOLVERS[event.key.toLowerCase()]?.(event);
}
