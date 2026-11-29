import { useState, type ReactNode } from 'react';
import type { HomeApi, RecentElementView } from '../features/home/api.js';
import { HomePage } from '../features/home/home-page.js';
import type { ElementRef } from './tab-store.js';

export interface HomeSupport {
  readonly api: HomeApi;
  /** Selects a collection in the sidebar so that its page is shown. */
  readonly onOpenCollection: (id: string) => void;
}

export interface HomeActions {
  readonly openRequest: (element: ElementRef) => void;
  readonly newRequest: () => void;
  readonly newCollection: (() => void) | undefined;
}

export interface HomeControl {
  /** The Home page while it is shown; null while a tab is shown. */
  readonly page: ReactNode;
  /** The Home button of the header. */
  readonly open: () => void;
  /** Called by every action that goes to a tab. */
  readonly close: () => void;
}

/**
 * Home is shown when the user asks for it and whenever no tab is open. Every action of the page goes to a tab or to
 * the sidebar and so closes it.
 */
export function useHome(
  support: HomeSupport | undefined,
  tabOpen: boolean,
  refreshKey: unknown,
  actions: HomeActions,
): HomeControl {
  const [asked, setAsked] = useState(false);
  const close = (): void => {
    setAsked(false);
  };
  const open = (): void => {
    setAsked(true);
  };
  const then =
    <A extends unknown[]>(action: (...args: A) => void) =>
    (...args: A): void => {
      close();
      action(...args);
    };
  const shown = support !== undefined && (asked || !tabOpen);
  return {
    open,
    close,
    page: shown ? (
      <HomePage
        api={support.api}
        refreshKey={refreshKey}
        onOpenRequest={then((element: RecentElementView) => {
          actions.openRequest({ elementId: element.id, title: element.name, method: element.method ?? 'GET' });
        })}
        onOpenCollection={then((element: RecentElementView) => {
          support.onOpenCollection(element.id);
        })}
        onNewRequest={then(actions.newRequest)}
        onNewCollection={then(() => {
          actions.newCollection?.();
        })}
      />
    ) : null,
  };
}

/** The Home page when it is shown, otherwise what the window shows for the open tab. */
export function HomeOr({ page, children }: { readonly page: ReactNode; readonly children: ReactNode }): ReactNode {
  return page ?? children;
}
