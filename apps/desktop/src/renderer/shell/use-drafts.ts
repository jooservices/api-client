import { newHttpRequest, withMethod, withName, type HttpRequest } from '@api-client/requests';
import { useEffect, useState } from 'react';
import type { MethodsApi } from '../features/request/api.js';
import * as store from './tab-store.js';

/** The request a tab starts with: a new request carrying the title and method the tab already shows. */
export function requestOfTab(tab: store.Tab): HttpRequest {
  return withMethod(withName(newHttpRequest(), tab.title), tab.method);
}

export interface Drafts {
  readonly drafts: Readonly<Record<string, HttpRequest>>;
  readonly customMethods: readonly string[];
  /** An edit of a request: it is kept, the tab shows its title and method, and the tab becomes unsaved. */
  readonly changeDraft: (tabId: string, request: HttpRequest) => void;
  readonly rememberMethod: (method: string) => void;
  /** The saved content of a tab's request: it becomes the draft without marking the tab unsaved. */
  readonly loadDraft: (tabId: string, request: HttpRequest) => void;
}

/** The request of each open tab and the custom methods of the profile. */
export function useDrafts(
  apply: (change: (s: store.TabState) => store.TabState) => void,
  methods?: MethodsApi,
  initial: Readonly<Record<string, HttpRequest>> = {},
): Drafts {
  const [drafts, setDrafts] = useState<Readonly<Record<string, HttpRequest>>>(initial);
  const [customMethods, setCustomMethods] = useState<readonly string[]>([]);
  useEffect(() => {
    void methods?.list().then(setCustomMethods);
  }, [methods]);
  return {
    drafts,
    customMethods,
    changeDraft: (tabId, request) => {
      setDrafts((current) => ({ ...current, [tabId]: request }));
      apply((s) => store.describeTab(store.edit(s, tabId), tabId, { title: request.name, method: request.method }));
    },
    loadDraft: (tabId, request) => {
      setDrafts((current) => ({ ...current, [tabId]: request }));
    },
    rememberMethod: (method) => {
      if (methods === undefined) setCustomMethods((current) => [...new Set([...current, method])]);
      else void methods.remember(method).then(setCustomMethods);
    },
  };
}
