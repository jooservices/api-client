import type { PaletteCommand } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { SearchApi, SearchHit } from '../features/search/api.js';
import { FindReplacePanel, type ScopeOption } from '../features/search/find-replace-panel.js';
import { SearchBox } from '../features/search/search-box.js';
import type { FooterHandler } from './footer-commands.js';
import type { ElementRef, Tab } from './tab-store.js';

export interface SearchSupport {
  readonly api: SearchApi;
  /** The collections and folders a find can be limited to. */
  readonly scopes: readonly ScopeOption[];
  /** Selects a collection or folder in the sidebar so that its page is shown. */
  readonly onOpenCollection: (id: string) => void;
  /** Called after a replace or an undo, so that the sidebar shows what is saved now. */
  readonly onChanged: () => void;
}

type Panel = 'search' | 'find' | undefined;

export interface SearchOpeners {
  /** Opens the search box; absent when the window has no search or no workspace is open. */
  readonly openSearch: (() => void) | undefined;
  readonly openFind: (() => void) | undefined;
  /** The Find and replace item of the Tools menu, by catalogue id; empty when there is no find. */
  readonly footer: Readonly<Partial<Record<string, FooterHandler>>>;
  readonly panel: Panel;
  readonly close: () => void;
}

/** Which of the search box and the find and replace panel is open, and the functions that open them. */
export function useSearchPanels(support: SearchSupport | undefined, workspaceId: string | undefined): SearchOpeners {
  const [panel, setPanel] = useState<Panel>(undefined);
  const available = support !== undefined && workspaceId !== undefined;
  const open = (which: 'search' | 'find'): (() => void) | undefined =>
    available
      ? () => {
          setPanel(which);
        }
      : undefined;
  const openFind = open('find');
  return {
    openSearch: open('search'),
    openFind,
    footer: openFind === undefined ? {} : { 'find-and-replace': { pressed: panel === 'find', run: openFind } },
    panel: available ? panel : undefined,
    close: () => {
      setPanel(undefined);
    },
  };
}

export interface SearchLayerProps {
  readonly support: SearchSupport | undefined;
  readonly workspaceId: string | undefined;
  readonly openers: SearchOpeners;
  /** The commands the search box lists after a greater-than sign. */
  readonly commands: readonly PaletteCommand[];
  /** The open tabs: those with unsaved edits are left alone by a replace. */
  readonly tabs: readonly Tab[];
  readonly onOpenRequest: (element: ElementRef) => void;
  /** Called after a replace or an undo, once the sidebar was told: the open tabs read what is saved now. */
  readonly onReplaced: () => void;
}

/** The saved elements whose tabs have edits that are not saved. */
function unsavedElements(tabs: readonly Tab[]): string[] {
  return tabs.flatMap((tab) => (tab.dirty && tab.elementId !== undefined ? [tab.elementId] : []));
}

/** The search box or the find and replace panel, whichever is open. */
export function SearchLayer({
  support,
  workspaceId,
  openers,
  commands,
  tabs,
  onOpenRequest,
  onReplaced,
}: SearchLayerProps): ReactNode {
  if (support === undefined || workspaceId === undefined) return null;
  if (openers.panel === 'find') {
    return (
      <FindReplacePanel
        api={support.api}
        workspaceId={workspaceId}
        scopes={support.scopes}
        unsaved={unsavedElements(tabs)}
        onChanged={() => {
          support.onChanged();
          onReplaced();
        }}
        onClose={openers.close}
      />
    );
  }
  if (openers.panel !== 'search') return null;
  const open = (hit: SearchHit): void => {
    if (hit.kind === 'request') onOpenRequest({ elementId: hit.id, title: hit.name, method: hit.method ?? 'GET' });
    else support.onOpenCollection(hit.id);
  };
  return (
    <SearchBox api={support.api} workspaceId={workspaceId} commands={commands} onOpen={open} onClose={openers.close} />
  );
}
