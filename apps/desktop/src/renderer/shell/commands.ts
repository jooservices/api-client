export type TabCommand = 'newTab' | 'closeTab' | 'forceCloseTab' | 'reopenClosedTab' | 'searchTabs' | 'sendRequest';

export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

/** The tab command for a key press (Ctrl on Windows and Linux, Cmd on macOS), if there is one. */
export function tabCommand(event: KeyLike): TabCommand | undefined {
  if (!event.ctrlKey && !event.metaKey) return undefined;
  const key = event.key.toLowerCase();
  if (key === 'enter') return 'sendRequest';
  if (key === 't') return event.shiftKey ? 'reopenClosedTab' : 'newTab';
  if (key === 'w') return event.altKey ? 'forceCloseTab' : 'closeTab';
  if (key === 'a' && event.shiftKey) return 'searchTabs';
  return undefined;
}
