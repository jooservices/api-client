import { useCallback, useEffect, useState } from 'react';
import type { Change, OverviewView, Outcome, Template, WorkspaceLists, WorkspacesApi } from './api.js';

export interface WorkspacesState {
  readonly lists: WorkspaceLists;
  readonly overview: OverviewView | undefined;
  readonly filter: string;
  /** The message of the last refused operation, empty when there is none. */
  readonly message: string;
}

export interface WorkspacesActions {
  readonly setFilter: (filter: string) => void;
  readonly select: (id: string) => Promise<void>;
  readonly create: (input: { name: string; description: string; template: Template }) => Promise<boolean>;
  readonly change: (change: Change) => Promise<boolean>;
  readonly duplicate: () => Promise<void>;
  readonly remove: (confirmation: string) => Promise<boolean>;
  readonly createDocument: (title: string, body: string) => Promise<void>;
  readonly updateDocument: (id: string, title: string, body: string) => Promise<void>;
  readonly pinDocument: (id: string) => Promise<void>;
  readonly transfer: (action: 'move' | 'copy', ids: readonly string[], toWorkspaceId: string) => Promise<void>;
}

const EMPTY: WorkspaceLists = { recent: [], all: [] };

/** Loads the workspaces and the overview of the selected one, and runs the changes the user makes. */
export function useWorkspaces(api: WorkspacesApi, initialId?: string): [WorkspacesState, WorkspacesActions] {
  const [lists, setLists] = useState<WorkspaceLists>(EMPTY);
  const [overview, setOverview] = useState<OverviewView | undefined>(undefined);
  const [filter, setFilterText] = useState('');
  const [message, setMessage] = useState('');

  const show = useCallback(
    async (id: string): Promise<void> => {
      const result = await api.overview(id);
      if (result.ok) setOverview(result.value);
      else setMessage(result.message);
    },
    [api],
  );

  const reload = useCallback(
    async (text: string): Promise<WorkspaceLists> => {
      const loaded = await api.list(text);
      setLists(loaded);
      return loaded;
    },
    [api],
  );

  useEffect(() => {
    void (async () => {
      const loaded = await reload('');
      const remembered = loaded.all.find((workspace) => workspace.id === initialId);
      const first = remembered ?? loaded.recent[0];
      if (first !== undefined) await show(first.id);
    })();
  }, [reload, show, initialId]);

  /** Runs a change; on success the lists and the overview are refreshed, on refusal the message is shown. */
  const run = useCallback(
    async <T>(call: Promise<Outcome<T>>, then: (value: T) => string): Promise<boolean> => {
      const result = await call;
      if (!result.ok) {
        setMessage(result.message);
        return false;
      }
      setMessage('');
      const target = then(result.value);
      await reload(filter);
      await show(target);
      return true;
    },
    [filter, reload, show],
  );

  const current = overview?.workspace.id ?? '';
  const keep = (): string => current;

  const actions: WorkspacesActions = {
    setFilter: (text) => {
      setFilterText(text);
      void reload(text);
    },
    select: async (id) => {
      await api.change(id, { kind: 'open' });
      await reload(filter);
      await show(id);
    },
    create: (input) => run(api.create(input), (workspace) => workspace.id),
    change: (change) => run(api.change(current, change), keep),
    duplicate: async () => {
      await run(api.duplicate(current), (workspace) => workspace.id);
    },
    remove: async (confirmation) => {
      const removed = await api.remove(current, confirmation);
      if (!removed.ok) {
        setMessage(removed.message);
        return false;
      }
      setMessage('');
      const loaded = await reload(filter);
      const next = loaded.all[0];
      setOverview(undefined);
      if (next !== undefined) await show(next.id);
      return true;
    },
    createDocument: async (title, body) => {
      await run(api.document({ action: 'create', workspaceId: current, title, body }), keep);
    },
    updateDocument: async (id, title, body) => {
      await run(api.document({ action: 'update', id, title, body }), keep);
    },
    pinDocument: async (id) => {
      await run(api.document({ action: 'pin', id }), keep);
    },
    transfer: async (action, ids, toWorkspaceId) => {
      await run(api.elements(action, ids, toWorkspaceId), keep);
    },
  };
  return [{ lists, overview, filter, message }, actions];
}
