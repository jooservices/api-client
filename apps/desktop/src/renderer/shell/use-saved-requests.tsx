import { parseSavedRequest, serializeRequest, withName, type AuthDraft, type HttpRequest } from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { NodeView } from '../features/collections/api.js';
import { pathOf } from '../features/collections/paths.js';
import type { RequestInfo } from '../features/request/request-details.js';
import type { SavedApi } from '../features/request/saved-api.js';
import { SaveDialog } from '../features/request/save-dialog.js';
import * as store from './tab-store.js';

/** What the window needs from the rest of the application to save requests. */
export interface SaveSupport {
  readonly api: SavedApi;
  /** Every node of the open workspace: the places to save to and the source of breadcrumbs. */
  readonly nodes: readonly NodeView[];
  /** Called after a save so that the tree is reloaded and the saved request is shown in it. */
  readonly onSaved: (id: string) => Promise<void>;
  /** Creates a collection (no parent) or a folder from the save dialog; answers the new id. */
  readonly createContainer: (parentId: string | undefined, name: string) => Promise<string | undefined>;
  /** Stores the documentation text of a request. */
  readonly onDescription: (id: string, text: string) => Promise<void>;
  /** Stores the authorization a new request was given before it was saved; without it none is stored. */
  readonly saveAuth?: (id: string, auth: AuthDraft) => Promise<void>;
}

interface Details {
  readonly info: RequestInfo;
  readonly description: string;
}

interface Asking {
  readonly tab: store.Tab;
  readonly thenClose: boolean;
}

export interface SavedRequests {
  /** Save: updates a saved request, or asks where to save a new one. */
  readonly save: (tab: store.Tab, thenClose?: boolean) => void;
  /** Save As: always asks where to save a copy. */
  readonly saveAs: (tab: store.Tab) => void;
  /** The dialog that is open, if any. */
  readonly dialog: ReactNode;
  /** The documentation and information of a saved request that has been read. */
  readonly details: (elementId: string) => Details | undefined;
  /** The names from the collection down to the request. */
  readonly breadcrumb: (elementId: string | undefined) => readonly string[];
  readonly setDescription: (elementId: string, text: string) => void;
  readonly autosave: boolean;
  readonly setAutosave: (on: boolean) => void;
  /** Reads the saved content of every tab without unsaved edits again, after something else changed the elements. */
  readonly reloadClean: () => void;
}

export interface SavedInputs {
  readonly support: SaveSupport | undefined;
  readonly state: store.TabState;
  readonly apply: (change: (s: store.TabState) => store.TabState) => void;
  readonly drafts: Readonly<Record<string, HttpRequest>>;
  readonly requestOf: (tab: store.Tab) => HttpRequest;
  readonly loadDraft: (tabId: string, request: HttpRequest) => void;
}

const AUTOSAVE_DELAY_MS = 1000;

const toDetails = (node: NodeView, createdBy: string | undefined): Details => ({
  info: { id: node.id, createdAt: node.createdAt, modifiedAt: node.modifiedAt, createdBy },
  description: node.description,
});

/** Reads a saved request and hands its content, when it can be read, and its details on; a request that cannot be read is left as it is. */
function readSaved(
  support: SaveSupport,
  id: string,
  then: (request: HttpRequest | undefined, details: Details) => void,
): void {
  void support.api
    .read(id)
    .then((result) => {
      if (!result.ok) return;
      const content = result.value.content;
      then(
        content === undefined ? undefined : parseSavedRequest(content),
        toDetails(result.value.node, result.value.createdBy),
      );
    })
    .catch(() => undefined);
}

/** What the save operations need: the support, the tabs and the places where results are kept. */
interface Context {
  readonly support: SaveSupport;
  readonly apply: SavedInputs['apply'];
  readonly requestOf: SavedInputs['requestOf'];
  readonly loadDraft: SavedInputs['loadDraft'];
  readonly remember: (elementId: string, details: Details) => void;
  readonly createdBy: (elementId: string) => string | undefined;
  readonly notice: (text: string) => void;
}

async function update(context: Context, tab: store.Tab, id: string, thenClose: boolean): Promise<void> {
  const request = context.requestOf(tab);
  const result = await context.support.api.update(id, {
    name: request.name,
    method: request.method,
    content: serializeRequest(request),
  });
  if (!result.ok) {
    context.notice(result.message);
    return;
  }
  context.notice('');
  context.apply((s) =>
    store.markSaved(store.describeTab(s, tab.id, { title: request.name, method: request.method }), tab.id),
  );
  context.remember(id, toDetails(result.value, context.createdBy(id)));
  await context.support.onSaved(id);
  if (thenClose) context.apply((s) => store.close(s, tab.id, true));
}

interface Choice {
  readonly parentId: string;
  readonly name: string;
  readonly description: string;
}

/** Saves the request of the tab as a new element; true when it was saved. */
async function create(context: Context, asking: Asking, choice: Choice): Promise<boolean> {
  const { tab } = asking;
  const request = withName(context.requestOf(tab), choice.name.trim());
  const result = await context.support.api.save({
    parentId: choice.parentId,
    name: request.name,
    description: choice.description,
    method: request.method,
    content: serializeRequest(request),
  });
  if (!result.ok) {
    context.notice(result.message);
    return false;
  }
  context.notice('');
  if (request.auth !== undefined && request.auth.type !== 'inherit') {
    await context.support.saveAuth?.(result.value.id, request.auth);
  }
  context.loadDraft(tab.id, { ...request, saved: true });
  context.apply((s) =>
    store.bindElement(s, tab.id, { elementId: result.value.id, title: request.name, method: request.method }),
  );
  context.remember(result.value.id, toDetails(result.value, undefined));
  await context.support.onSaved(result.value.id);
  if (asking.thenClose) context.apply((s) => store.close(s, tab.id, true));
  return true;
}

/**
 * Saving the requests of the tabs: opens the content of a saved request when its tab opens, saves and saves as through
 * the dialog, shows the information of a saved request, and saves edits by itself while Autosave is on.
 */
export function useSavedRequests(inputs: SavedInputs): SavedRequests {
  const { t } = useI18n();
  const { support, state, apply, drafts, requestOf, loadDraft } = inputs;
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Details>>(new Map());
  const [asking, setAsking] = useState<Asking | undefined>(undefined);
  const [notice, setNotice] = useState('');
  const [autosave, setAutosave] = useState(false);
  const requested = useRef(new Set<string>());

  const remember = (elementId: string, details: Details): void => {
    setLoaded((current) => new Map(current).set(elementId, details));
  };

  useEffect(() => {
    if (support === undefined) return;
    for (const tab of state.tabs) {
      const id = tab.elementId;
      if (id === undefined || requested.current.has(tab.id)) continue;
      requested.current.add(tab.id);
      readSaved(support, id, (request, details) => {
        if (request !== undefined && drafts[tab.id] === undefined) loadDraft(tab.id, request);
        remember(id, details);
      });
    }
  }, [support, state.tabs, drafts, loadDraft]);

  const context: Context | undefined =
    support === undefined
      ? undefined
      : {
          support,
          apply,
          requestOf,
          loadDraft,
          remember,
          createdBy: (elementId) => loaded.get(elementId)?.info.createdBy,
          notice: setNotice,
        };

  const save = (tab: store.Tab, thenClose = false): void => {
    if (context === undefined) return;
    if (tab.elementId === undefined) setAsking({ tab, thenClose });
    else void update(context, tab, tab.elementId, thenClose);
  };

  const active = state.tabs.find((tab) => tab.id === state.activeId);
  const autosaving = autosave && active?.dirty === true && active.elementId !== undefined ? active : undefined;
  const draftOfAutosaving = autosaving === undefined ? undefined : drafts[autosaving.id];
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });
  useEffect(() => {
    if (autosaving === undefined) return undefined;
    const timer = setTimeout(() => {
      latestSave.current(autosaving);
    }, AUTOSAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [autosaving, draftOfAutosaving]);

  const dialog =
    asking === undefined || context === undefined ? null : (
      <>
        <SaveDialog
          title={t('saveDialog.title')}
          initialName={requestOf(asking.tab).name}
          nodes={context.support.nodes}
          createContainer={context.support.createContainer}
          onSave={(choice) => {
            void create(context, asking, choice).then((done) => {
              if (done) setAsking(undefined);
            });
          }}
          onCancel={() => {
            setAsking(undefined);
          }}
        />
        {notice === '' ? null : <p role="alert">{notice}</p>}
      </>
    );

  return {
    save,
    saveAs: (tab) => {
      setAsking({ tab, thenClose: false });
    },
    dialog,
    details: (elementId) => loaded.get(elementId),
    breadcrumb: (elementId) => pathOf(support?.nodes ?? [], elementId ?? ''),
    setDescription: (elementId, text) => {
      const current = loaded.get(elementId);
      if (current === undefined || support === undefined) return;
      remember(elementId, { ...current, description: text });
      void support.onDescription(elementId, text);
    },
    autosave,
    setAutosave,
    reloadClean: () => {
      if (support === undefined) return;
      for (const tab of state.tabs) {
        const id = tab.elementId;
        if (id === undefined || tab.dirty) continue;
        readSaved(support, id, (request, details) => {
          if (request !== undefined) loadDraft(tab.id, request);
          remember(id, details);
        });
      }
    },
  };
}
