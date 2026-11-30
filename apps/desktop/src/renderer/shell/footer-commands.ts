type FooterPlacement = 'footer' | 'tools';

interface CatalogueEntry {
  readonly id: string;
  readonly title: string;
  readonly placement: FooterPlacement;
}

/**
 * Every footer item the product will have, in order. An item is one entry here; it shows in the footer, in the Tools
 * menu and in the command palette only when the window has a handler for it, so items of epics that are not delivered
 * yet stay hidden.
 */
const CATALOGUE: readonly CatalogueEntry[] = [
  { id: 'console', title: 'Console', placement: 'footer' },
  { id: 'runner', title: 'Runner', placement: 'footer' },
  { id: 'vault', title: 'Vault', placement: 'footer' },
  { id: 'cookies', title: 'Cookies', placement: 'footer' },
  { id: 'globals', title: 'Globals', placement: 'tools' },
  { id: 'capture-traffic', title: 'Capture traffic', placement: 'tools' },
  { id: 'find-and-replace', title: 'Find and replace', placement: 'tools' },
  { id: 'terminal', title: 'Terminal', placement: 'tools' },
  { id: 'trash', title: 'Trash', placement: 'tools' },
  { id: 'settings', title: 'Settings', placement: 'tools' },
  { id: 'troubleshooting', title: 'Troubleshooting', placement: 'tools' },
];

export interface FooterHandler {
  /** Whether the item shows something now (a drawer that is open). */
  readonly pressed: boolean;
  readonly run: () => void;
}

export interface FooterCommand extends CatalogueEntry {
  readonly pressed: boolean;
  readonly run: () => void;
}

/** The footer commands that have a handler, in catalogue order. */
export function footerCommands(handlers: Readonly<Partial<Record<string, FooterHandler>>>): FooterCommand[] {
  return CATALOGUE.flatMap((entry) => {
    const handler = handlers[entry.id];
    return handler === undefined ? [] : [{ ...entry, pressed: handler.pressed, run: handler.run }];
  });
}
