import { GuestBanner, GuestChip } from '@api-client/ui';
import { useCallback, useState, type ReactNode } from 'react';
import type { FlowProps } from './flow.js';
import type { SessionApi, SessionSnapshot } from './api.js';
import type { MethodsApi } from '../request/api.js';
import type { ExecutionApi } from '../request/execution-api.js';
import type { Engine } from '../response/engine.js';
import type { ConsoleApi } from '../console/api.js';
import type { ExamplesApi } from '../examples/api.js';
import type { HistoryApi } from '../history/api.js';
import type { ChangelogApi } from '../changelog/api.js';
import type { HomeApi } from '../home/api.js';
import type { SearchApi } from '../search/api.js';
import type { SearchSupport } from '../../shell/use-search.js';
import { ChangelogPanel } from '../changelog/changelog-panel.js';
import type { CertificatesApi } from '../certificates/api.js';
import type { ProxyApi } from '../proxy/api.js';
import type { SnippetApi } from '../code/api.js';
import type { CookiesApi } from '../cookies/api.js';
import type { PresetsApi } from '../request/presets-api.js';
import type { AuthApi } from '../auth/api.js';
import { AuthProvider } from '../auth/context.js';
import type { AuthDraft } from '@api-client/requests';
import { NodeAuth } from '../auth/node-auth.js';
import { useParentFocus, type ParentFocus } from '../auth/use-parent-focus.js';
import type { EnvironmentsApi } from '../environments/api.js';
import { CollectionVariables } from '../environments/collection-variables.js';
import type { VariablesApi } from '../variables/api.js';
import type { AppSettingsApi } from '../settings/api.js';
import { useSettingsWindow } from '../settings/use-settings-window.js';
import { useCoachMark } from '../settings/use-coach-mark.js';
import { useShortcutConfig } from '../settings/use-shortcut-config.js';
import { MainWindow } from '../../shell/main-window.js';
import { parseLayout, type Layout } from '../../shell/layout.js';
import { useIdleLock } from '../../shell/use-idle-lock.js';
import { useLayoutSaver } from '../../shell/use-layout-saver.js';
import type { CollectionsApi } from '../collections/api.js';
import type { SavedApi } from '../request/saved-api.js';
import { curlOfSaved } from '../request/saved-curl.js';
import { CollectionPage } from '../collections/collection-page.js';
import { CollectionsTree } from '../collections/collections-tree.js';
import { useCollections, type CollectionsActions, type CollectionsState } from '../collections/use-collections.js';
import type { ProfilesApi } from '../profiles/api.js';
import type { ManageApi } from '../profiles/manage-api.js';
import { LockOverlay } from './lock-overlay.js';
import { SettingsOverlay } from './settings-overlay.js';
import { SaveOverlay, isSaving } from './save-flow.js';
import type { WorkspacesApi } from '../workspaces/api.js';
import { WorkspacesPane } from '../workspaces/workspaces-pane.js';
import { CloseDialog } from './screens.js';
import { useAccount } from './use-account.js';
import { useUnsavedItems } from './use-unsaved-items.js';

type Machine = Pick<FlowProps, 'state' | 'send'>;

/** The guest banner for a guest, or the notice about a setting that could not be applied for a signed-in profile. */
function SessionBanner({
  state,
  send,
  signedIn,
  notice,
}: Machine & { readonly signedIn: boolean; readonly notice: string }): ReactNode {
  if (signedIn) return notice === '' ? null : <span role="status">{notice}</span>;
  if (state.context.bannerCollapsed) return null;
  return (
    <GuestBanner
      onSignIn={() => {
        send({ type: 'SAVE_SIGN_IN' });
      }}
      onCreateProfile={() => {
        send({ type: 'SAVE_CREATE' });
      }}
      onCollapse={() => {
        send({ type: 'COLLAPSE_BANNER' });
      }}
    />
  );
}

/** Stores the authorization a new request was given before it was saved; there is no workspace to store it in yet. */
function saveAuthOf(
  auth: AuthApi,
  workspaceId: string | undefined,
): { readonly saveAuth?: (id: string, config: AuthDraft) => Promise<void> } {
  if (workspaceId === undefined) return {};
  return {
    saveAuth: async (id, config) => {
      await auth.set(id, workspaceId, config);
    },
  };
}

/** The page of the selected collection or folder, shown below the open tab. */
function collectionPage(
  tree: CollectionsState,
  actions: CollectionsActions,
  environments: EnvironmentsApi,
  focus: ParentFocus | undefined,
): ReactNode {
  const page = tree.overview;
  if (page === undefined || page.node.kind === 'request') return null;
  const opened = focus?.id === page.node.id ? focus : undefined;
  return (
    <CollectionPage
      key={`${page.node.id}:${String(opened?.token ?? 0)}`}
      overview={page}
      {...(opened === undefined ? {} : { initialTab: 'Authorization' })}
      authorization={
        <NodeAuth ownerId={page.node.id} workspaceId={page.node.workspaceId} isFolder={page.node.kind === 'folder'} />
      }
      onDescription={(description) => {
        void actions.setDescription(page.node.id, description);
      }}
      onTags={(tags) => {
        void actions.setTags(page.node.id, tags);
      }}
      onStatus={(status) => {
        void actions.setStatus(page.node.id, status);
      }}
      onAddRequest={() => {
        void actions.add(page.node.id, 'request');
      }}
      variables={
        page.node.kind === 'collection' ? (
          <CollectionVariables api={environments} workspaceId={page.node.workspaceId} collectionId={page.node.id} />
        ) : undefined
      }
    />
  );
}

/** The chip of a guest session in the header, with the number of items it holds; nothing for anyone else. */
function SessionChip({
  state,
  send,
  session,
}: Machine & { readonly session: Pick<SessionApi, 'unsavedItems'> }): ReactNode {
  const isGuest = state.context.snapshot.state === 'guest';
  const count = useUnsavedItems(session, isGuest);
  if (!isGuest) return null;
  return (
    <GuestChip
      count={count}
      onCreateProfile={() => {
        send({ type: 'SAVE_CREATE' });
      }}
      onSignIn={() => {
        send({ type: 'SAVE_SIGN_IN' });
      }}
    />
  );
}

/** The collection the selected element belongs to, whose changelog the right sidebar shows. */
function rootOf(tree: CollectionsState): string | undefined {
  const byId = new Map(tree.nodes.map((node) => [node.id, node]));
  let current = tree.selectedId === undefined ? undefined : byId.get(tree.selectedId);
  while (current?.parentId !== undefined) current = byId.get(current.parentId);
  return current?.id;
}

/** The search box and find and replace over the workspace. */
function searchSupport(
  api: SearchApi,
  tree: CollectionsState,
  actions: CollectionsActions,
  onChanged: () => void,
): SearchSupport {
  const scopes = tree.nodes
    .filter((node) => node.kind !== 'request')
    .map((node) => ({ id: node.id, label: node.name }));
  return {
    api,
    scopes,
    onOpenCollection: (id) => {
      void actions.select(id);
    },
    onChanged,
  };
}

/** What the footer says about the session: the profile name, or "Guest session". */
const sessionLabel = (snapshot: SessionSnapshot): string =>
  snapshot.state === 'guest' ? 'Guest session' : (snapshot.profile?.name ?? '');

const isLocked = (state: Machine['state']): boolean =>
  state.matches({ workbench: 'locking' }) ||
  state.matches({ workbench: 'locked' }) ||
  state.matches({ workbench: 'unlocking' });

/**
 * The window of a session: the guest banner only for guests, the profile menu, the lock screen and the close dialog
 * while a close is requested. A signed-in profile gets its workspace and tabs back and keeps them up to date.
 */
export function Workbench({
  state,
  send,
  session,
  methods,
  workspaces,
  execution,
  engine,
  presets,
  auth,
  variables,
  environments,
  collections,
  saved,
  profiles,
  manage,
  history,
  requestConsole,
  cookies,
  certificates,
  proxy,
  examples,
  changelog,
  snippets,
  home,
  search,
  appSettings,
  onSettingsChanged,
}: Machine & {
  /** The application settings (Ctrl or Cmd and comma); without it the settings window is not offered. */
  readonly appSettings?: AppSettingsApi | undefined;
  /** Called after the settings window changed an option, for what lives above the workbench (the theme). */
  readonly onSettingsChanged?: (() => void) | undefined;
  /** The examples of saved requests; without it Save as example and the Examples panel are not offered. */
  readonly examples?: ExamplesApi | undefined;
  readonly profiles: ProfilesApi;
  readonly manage: ManageApi;
  readonly session: SessionApi;
  readonly methods: MethodsApi;
  readonly workspaces: WorkspacesApi;
  readonly execution: ExecutionApi;
  readonly engine: Engine;
  readonly presets: PresetsApi;
  /** The authorization of requests, folders and collections. */
  readonly auth: AuthApi;
  /** The variables of the open workspace; without it undefined variables are not flagged. */
  readonly variables?: VariablesApi | undefined;
  /** The environments and the variable tables of the open workspace; without it they are not offered. */
  readonly environments: EnvironmentsApi;
  readonly collections: CollectionsApi;
  readonly history: HistoryApi;
  readonly saved: SavedApi;
  readonly requestConsole: ConsoleApi;
  /** The cookie jar of the open workspace and Manage Cookies. */
  readonly cookies: CookiesApi;
  /** The client certificates of Settings > Certificates; without it that tab shows only the CA options. */
  readonly certificates?: CertificatesApi | undefined;
  /** The proxy password of Settings > Proxy; without it that tab shows only the options. */
  readonly proxy?: ProxyApi | undefined;
  readonly changelog: ChangelogApi;
  /** The Code panel of the right sidebar. */
  readonly snippets: SnippetApi;
  readonly home: HomeApi;
  /** The search box and find and replace of the open workspace. */
  readonly search: SearchApi;
}): ReactNode {
  const snapshot = state.context.snapshot;
  const profile = snapshot.profile;
  const signedIn = snapshot.state === 'signedIn' || snapshot.state === 'locked';
  const locked = isLocked(state);
  const [remembered] = useState<Layout | undefined>(() => (signedIn ? parseLayout(snapshot.layout) : undefined));
  const [workspaceId, setWorkspaceId] = useState<string | undefined>(undefined);
  const [changes, setChanges] = useState(0);
  const refreshed = useCallback((): void => {
    setChanges((count) => count + 1);
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const shortcutConfig = useShortcutConfig(appSettings);
  const coachMark = useCoachMark(appSettings);
  const refreshShortcuts = shortcutConfig.refresh;
  const settingsChanged = useCallback((): void => {
    refreshShortcuts();
    onSettingsChanged?.();
  }, [refreshShortcuts, onSettingsChanged]);
  const appSettingsWindow = useSettingsWindow(appSettings, locked, settingsChanged, certificates, proxy);
  const [tree, actions] = useCollections(collections, workspaceId, `${String(profile?.id)}:${String(changes)}`);
  const parent = useParentFocus(tree.selectedId, actions.select);
  const saveLayout = useCallback(
    (layout: string): void => {
      void session.saveLayout(layout);
    },
    [session],
  );
  const rememberTabs = useLayoutSaver(signedIn && !locked, workspaceId, saveLayout);
  const lock = useCallback((): void => {
    send({ type: 'LOCK' });
  }, [send]);
  useIdleLock(state.matches({ workbench: 'open' }) ? snapshot.autoLockMinutes : undefined, lock);
  const openSettings = useCallback((): void => {
    setSettingsOpen(true);
  }, []);
  const account = useAccount({ signedIn, snapshot, session, send, workspaceId, lock, openSettings });
  return (
    <AuthProvider value={{ api: auth, openParent: parent.open }}>
      <SaveOverlay state={state} send={send} profiles={profiles} session={session} />
      <div hidden={isSaving(state)}>
        <MainWindow
          methods={methods}
          execution={execution}
          engine={engine}
          presets={presets}
          variables={variables}
          environments={{ api: environments }}
          history={history}
          requestConsole={requestConsole}
          cookies={{ api: cookies, workspaceId }}
          examples={examples}
          trash={{ api: changelog, workspaceId, refreshOn: tree.nodes, onRecovered: refreshed }}
          home={{
            api: home,
            onOpenCollection: (id) => {
              void actions.select(id);
            },
          }}
          code={{ api: snippets }}
          rail={
            <ChangelogPanel api={changelog} collectionId={rootOf(tree)} refreshOn={tree.nodes} onReverted={refreshed} />
          }
          search={searchSupport(search, tree, actions, refreshed)}
          workspaceId={workspaceId}
          chip={<SessionChip state={state} send={send} session={session} />}
          banner={<SessionBanner state={state} send={send} signedIn={signedIn} notice={account.notice} />}
          sessionLabel={sessionLabel(snapshot)}
          extraFooter={appSettingsWindow.footer}
          shortcuts={shortcutConfig.config}
          coach={coachMark}
          onOpenSettings={appSettingsWindow.open}
          saving={{
            api: saved,
            nodes: tree.nodes,
            onSaved: actions.reveal,
            createContainer: actions.createContainer,
            onDescription: actions.setDescription,
            ...saveAuthOf(auth, workspaceId),
          }}
          initialLayout={remembered}
          onLayoutChange={rememberTabs}
          account={account.menu}
          workspaces={
            <WorkspacesPane
              key={profile?.id}
              api={workspaces}
              onSelectedChange={setWorkspaceId}
              initialId={remembered?.workspaceId}
            />
          }
          collections={(open) => (
            <CollectionsTree
              state={tree}
              actions={actions}
              onOpenRequest={(node) => {
                open({ elementId: node.id, title: node.name, method: String(node.method) });
              }}
              curlOf={(node) => curlOfSaved(saved, node.id)}
            />
          )}
          collectionPage={collectionPage(tree, actions, environments, parent.focus)}
          onCreateCollection={() => {
            void actions.createCollection();
          }}
        />
      </div>
      <SettingsOverlay
        open={settingsOpen}
        available={signedIn && !locked}
        profile={profile}
        api={manage}
        onClose={() => {
          setSettingsOpen(false);
        }}
        onSnapshot={(next) => {
          send({ type: 'SNAPSHOT', snapshot: next });
        }}
        onGone={() => {
          setSettingsOpen(false);
          send({ type: 'RELOAD' });
        }}
      />
      {appSettingsWindow.window}
      <LockOverlay locked={locked} profile={profile} failure={state.context.signInFailure} send={send} />
      {state.matches({ workbench: 'closing' }) ? (
        <CloseDialog
          onCancel={() => {
            send({ type: 'CANCEL' });
          }}
          onDiscard={() => {
            send({ type: 'DISCARD' });
          }}
          onSignIn={() => {
            send({ type: 'SAVE_SIGN_IN' });
          }}
          onCreateProfile={() => {
            send({ type: 'SAVE_CREATE' });
          }}
        />
      ) : null}
    </AuthProvider>
  );
}
