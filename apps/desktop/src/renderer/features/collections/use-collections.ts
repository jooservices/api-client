import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CollectionChange, CollectionsApi, NodeView, OverviewView, Outcome } from './api.js';
import { expandableIds, type Target } from './tree-model.js';

export interface CollectionsState {
  readonly nodes: readonly NodeView[];
  readonly expanded: ReadonlySet<string>;
  readonly selectedId: string | undefined;
  /** The node whose name is being edited inline. */
  readonly renamingId: string | undefined;
  readonly overview: OverviewView | undefined;
  /** The message of the last refused operation, empty when there is none. */
  readonly message: string;
  /** The ids that Copy put on the clipboard of the sidebar. */
  readonly clipboard: readonly string[];
  /** The last delete, which can still be undone. */
  readonly undo: { readonly token: string; readonly name: string } | undefined;
  /** The tags the sidebar filters by; empty shows every collection. */
  readonly tagFilter: readonly string[];
}

export interface CollectionsActions {
  readonly createCollection: () => Promise<void>;
  readonly add: (parentId: string, kind: 'folder' | 'request') => Promise<void>;
  readonly select: (id: string) => Promise<void>;
  readonly toggle: (id: string) => void;
  readonly expandAll: () => void;
  readonly collapseAll: () => void;
  readonly startRename: (id: string) => void;
  readonly cancelRename: () => void;
  readonly rename: (id: string, name: string) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
  readonly undoDelete: (token: string) => Promise<void>;
  /** Ends the offer to undo, when the time is over. */
  readonly dismissUndo: () => void;
  readonly copy: (id: string) => void;
  /** Pastes the clipboard into the container; `asCopy` always names the pasted items "Name copy". */
  readonly paste: (parentId: string, asCopy: boolean) => Promise<void>;
  /** Ctrl/Cmd+drag: copies the element into the container. */
  readonly copyInto: (id: string, parentId: string) => Promise<void>;
  /** Reloads the tree, selects the node and opens every level above it, so that it is visible. */
  readonly reveal: (id: string) => Promise<void>;
  /** Creates a collection (no parent) or a folder from the save dialog; answers the new id. */
  readonly createContainer: (parentId: string | undefined, name: string) => Promise<string | undefined>;
  readonly duplicate: (id: string) => Promise<void>;
  readonly move: (id: string, target: Target) => Promise<void>;
  readonly sort: (parentId: string | undefined, by: 'name' | 'method') => Promise<void>;
  readonly setDescription: (id: string, description: string) => Promise<void>;
  readonly setTags: (id: string, tags: readonly string[]) => Promise<void>;
  readonly setStatus: (id: string, status: string) => Promise<void>;
  /** Adds the tag to the sidebar filter, or removes it when it is already there. */
  readonly toggleTagFilter: (tag: string) => void;
  readonly clearTagFilter: () => void;
}

const NEW_COLLECTION = 'New Collection';
const NEW_FOLDER = 'New Folder';
const NEW_REQUEST = 'New Request';

/** The tree of the workspace and the page of the selected collection or folder, with the changes the user makes. */
export function useCollections(
  api: CollectionsApi,
  workspaceId: string | undefined,
  /** Anything that changes when the content behind the same workspace id changed (a saved guest session). */
  refreshKey?: string,
): [CollectionsState, CollectionsActions] {
  const [nodes, setNodes] = useState<readonly NodeView[]>([]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [renamingId, setRenamingId] = useState<string | undefined>(undefined);
  const [overview, setOverview] = useState<OverviewView | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [clipboard, setClipboard] = useState<readonly string[]>([]);
  const [undo, setUndo] = useState<CollectionsState['undo']>(undefined);
  const [tagFilter, setTagFilter] = useState<readonly string[]>([]);

  const reload = useCallback(async (): Promise<void> => {
    setNodes(workspaceId === undefined ? [] : await api.tree(workspaceId));
  }, [api, workspaceId, refreshKey]);

  const show = useCallback(
    async (id: string | undefined): Promise<void> => {
      setSelectedId(id);
      if (id === undefined) {
        setOverview(undefined);
        return;
      }
      const result = await api.overview(id);
      if (result.ok) setOverview(result.value);
      else setMessage(result.message);
    },
    [api],
  );

  useEffect(() => {
    void reload();
    setSelectedId(undefined);
    setOverview(undefined);
  }, [reload]);

  /** Runs a change; on success the tree and the open page are refreshed, on refusal the message is shown. */
  const run = useCallback(
    async (call: Promise<Outcome<{ id: string }>>, open?: (id: string) => void): Promise<boolean> => {
      const result = await call;
      if (!result.ok) {
        setMessage(result.message);
        return false;
      }
      setMessage('');
      await reload();
      open?.(result.value.id);
      return true;
    },
    [reload],
  );

  const refreshOpen = useCallback(async (): Promise<void> => {
    if (selectedId !== undefined) await show(selectedId);
  }, [selectedId, show]);

  const change = useCallback(
    async (request: CollectionChange): Promise<void> => {
      if (await run(api.change(request))) await refreshOpen();
    },
    [api, refreshOpen, run],
  );

  const actions: CollectionsActions = useMemo(
    () => ({
      createCollection: async () => {
        if (workspaceId === undefined) return;
        await run(api.create(workspaceId, NEW_COLLECTION), (id) => {
          setRenamingId(id);
          void show(id);
        });
      },
      add: async (parentId, kind) => {
        const request: CollectionChange =
          kind === 'folder'
            ? { action: 'addFolder', parentId, name: NEW_FOLDER }
            : { action: 'addRequest', parentId, name: NEW_REQUEST };
        await run(api.change(request), (id) => {
          setExpanded((current) => new Set([...current, parentId]));
          setRenamingId(id);
        });
        await refreshOpen();
      },
      select: show,
      toggle: (id) => {
        setExpanded((current) => {
          const next = new Set(current);
          if (!next.delete(id)) next.add(id);
          return next;
        });
      },
      expandAll: () => {
        setExpanded(new Set(expandableIds(nodes)));
      },
      collapseAll: () => {
        setExpanded(new Set());
      },
      startRename: setRenamingId,
      cancelRename: () => {
        setRenamingId(undefined);
      },
      rename: async (id, name) => {
        setRenamingId(undefined);
        await change({ action: 'rename', id, name });
      },
      remove: async (id) => {
        const result = await api.remove(id);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        setMessage('');
        setUndo({ token: result.value.token, name: result.value.name });
        await reload();
        if (id === selectedId) await show(undefined);
        else await refreshOpen();
      },
      dismissUndo: () => {
        setUndo(undefined);
      },
      undoDelete: async (token) => {
        const result = await api.undo(token);
        setUndo(undefined);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        await reload();
        await refreshOpen();
      },
      copy: (id) => {
        setClipboard([id]);
      },
      paste: async (parentId, asCopy) => {
        const result = await api.copy(clipboard, parentId, asCopy);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        setMessage('');
        setExpanded((current) => new Set([...current, parentId]));
        await reload();
        await refreshOpen();
      },
      copyInto: async (id, parentId) => {
        const result = await api.copy([id], parentId, false);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        setMessage('');
        setExpanded((current) => new Set([...current, parentId]));
        await reload();
      },
      reveal: async (id) => {
        const fresh = workspaceId === undefined ? [] : await api.tree(workspaceId);
        setNodes(fresh);
        const ancestors: string[] = [];
        const byId = new Map(fresh.map((node) => [node.id, node]));
        for (let at = byId.get(id)?.parentId; at !== undefined; at = byId.get(at)?.parentId) ancestors.push(at);
        setExpanded((current) => new Set([...current, ...ancestors]));
        await show(id);
      },
      createContainer: async (parentId, name) => {
        if (parentId === undefined && workspaceId === undefined) return undefined;
        const result =
          parentId === undefined
            ? await api.create(String(workspaceId), name)
            : await api.change({ action: 'addFolder', parentId, name });
        if (!result.ok) {
          setMessage(result.message);
          return undefined;
        }
        await reload();
        return result.value.id;
      },
      duplicate: async (id) => {
        await run(api.change({ action: 'duplicate', id }));
      },
      move: async (id, target) => {
        await change({
          action: 'move',
          id,
          ...(target.parentId === undefined ? {} : { parentId: target.parentId }),
          index: target.index,
        });
      },
      sort: async (parentId, by) => {
        if (workspaceId === undefined) return;
        await change({ action: 'sort', workspaceId, ...(parentId === undefined ? {} : { parentId }), by });
      },
      setDescription: async (id, description) => {
        await change({ action: 'description', id, description });
      },
      setTags: async (id, tags) => {
        await change({ action: 'tags', id, tags: [...tags] });
      },
      setStatus: async (id, status) => {
        await change({ action: 'status', id, status });
      },
      toggleTagFilter: (tag) => {
        setTagFilter((current) =>
          current.some((own) => own.toLowerCase() === tag.toLowerCase())
            ? current.filter((own) => own.toLowerCase() !== tag.toLowerCase())
            : [...current, tag],
        );
      },
      clearTagFilter: () => {
        setTagFilter([]);
      },
    }),
    [api, change, clipboard, nodes, refreshOpen, reload, run, selectedId, show, workspaceId],
  );
  return [{ nodes, expanded, selectedId, renamingId, overview, message, clipboard, undo, tagFilter }, actions];
}
