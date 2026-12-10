import {
  newHttpRequest,
  parseSavedRequest,
  requestFromSent,
  urlToSend,
  withName,
  withUrl,
  withVerifyTls,
  type HttpRequest,
} from '@api-client/requests';
import {
  AppShell,
  CoachMark,
  Dialog,
  ShortcutHintsProvider,
  Tabs,
  commandTitle,
  useCommandTitle,
  useI18n,
  type MenuItem,
  MenuButton,
} from '@api-client/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_WORKSPACE } from '../../shared/history-channels.js';
import type { ConsoleApi } from '../features/console/api.js';
import type { MethodsApi } from '../features/request/api.js';
import type { ExecutionApi } from '../features/request/execution-api.js';
import type { PresetsApi } from '../features/request/presets-api.js';
import { type RunState } from '../features/request/run-status.js';
import { NewDialog } from '../features/request/new-dialog.js';
import type { HistoryApi, HistoryEntryView } from '../features/history/api.js';
import { ComparePrevious } from '../features/history/compare-previous.js';
import { HistoryPanel } from '../features/history/history-panel.js';
import { RequestDetails } from '../features/request/request-details.js';
import { RequestEditor } from '../features/request/request-editor.js';
import { PinChanged } from '../features/environments/pin-context.js';
import { FileActionsProvider } from '../features/request/file-actions.js';
import { useEnvironments, type EnvironmentSupport } from '../features/environments/use-environments.js';
import { ProtectionLayer } from '../features/request/protection-dialog.js';
import type { VariablesApi } from '../features/variables/api.js';
import { useCreateVariable } from '../features/variables/create-variable.js';
import { localEngine, type Engine } from '../features/response/engine.js';
import { ResponseLayout } from '../features/response/response-pane.js';
import { profileItems, type AccountMenu } from './account-menu.js';
import { layoutOf, startWindow, type Layout } from './layout.js';
import { LIMITS, defaultSizes, resize, type LayoutSizes } from './layout-sizes.js';
import type { SnippetApi } from '../features/code/api.js';
import { CodeRail } from '../features/code/code-rail.js';
import * as store from './tab-store.js';
import { useCompact } from './use-compact.js';
import { useSignOut } from './use-sign-out.js';
import { requestOfTab, useDrafts } from './use-drafts.js';
import { unavailableExecution, useExecutions } from './use-executions.js';
import type { ExamplesApi } from '../features/examples/api.js';
import type { ResponseView } from '../features/response/response-summary.js';
import { useExamples } from './use-examples.js';
import { useSavedRequests, type SavedRequests, type SaveSupport } from './use-saved-requests.js';
import { useConsoleDrawer } from './use-console-drawer.js';
import { useCookiesDialog, type CookiesSupport } from './use-cookies-dialog.js';
import { useTrashDrawer, type TrashSupport } from './use-trash-drawer.js';
import { footerCommands, type FooterHandler } from './footer-commands.js';
import { FooterItems, PaletteHost } from './footer-items.js';
import { type ShortcutConfig } from './use-shortcuts.js';
import { useWindowShortcuts } from './use-window-shortcuts.js';
import { SavePrompt } from './save-prompt.js';
import { paletteCommands, shortcutHints } from './palette-commands.js';
import { SearchLayer, useSearchPanels, type SearchSupport } from './use-search.js';
import { HomeOr, useHome, type HomeSupport } from './use-home.js';

export interface MainWindowProps {
  /** The guest banner (or nothing) shown in the header. */
  readonly banner: ReactNode;
  /** The guest chip shown in the header of a guest session (none for a signed-in profile). */
  readonly chip?: ReactNode;
  /** What the footer says about the session: "Guest session" or the profile name. */
  readonly sessionLabel?: string;
  /** Footer and Tools items the window hosts for other features (Settings), by catalogue id. */
  readonly extraFooter?: Readonly<Partial<Record<string, FooterHandler>>> | undefined;
  /** Elements the sidebar lists; opening one uses the preview tab. */
  readonly elements?: readonly store.ElementRef[];
  /** Subscribes to changes of elements made elsewhere; returns the function that stops listening. */
  readonly onExternalChange?: (listener: (elementId: string) => void) => () => void;
  /** The custom HTTP methods of the profile; without it they are only kept while the window is open. */
  readonly methods?: MethodsApi;
  /** The workspaces of the profile, shown below the open tab. */
  readonly workspaces?: ReactNode;
  /** Sending, cancelling and saving requests; without it the Send button does nothing. */
  readonly execution?: ExecutionApi;
  /** Formats and filters large bodies; the window passes one that runs in a worker. */
  readonly engine?: Engine;
  /** The header presets of the profile; without it the Presets menu of the Headers tab is not offered. */
  readonly presets?: PresetsApi | undefined;
  /** The Collections panel of the sidebar; it receives the function that opens a request in the preview tab. */
  readonly collections?: (open: (element: store.ElementRef) => void) => ReactNode;
  /** Saving requests into the collections of the open workspace; without it Save is not offered. */
  readonly saving?: SaveSupport | undefined;
  /** The page of the selected collection or folder, shown below the open tab. */
  readonly collectionPage?: ReactNode;
  /** Called when New > Collection is chosen. */
  readonly onCreateCollection?: () => void;
  /** The shortcuts of the window (Settings > Shortcuts); the defaults when absent. */
  readonly shortcuts?: ShortcutConfig | undefined;
  /** Opens the settings window (the Settings shortcut); absent when there are no settings to show. */
  readonly onOpenSettings?: (() => void) | undefined;
  /** The first-start coach mark that points to the search shortcut; absent when there is none to show. */
  readonly coach?: { readonly visible: boolean; readonly dismiss: () => void } | undefined;
  /** The request history; without it the History panel of the sidebar stays empty. */
  readonly history?: HistoryApi;
  /** The console of the requests sent; without it the Console button of the footer does nothing. */
  readonly requestConsole?: ConsoleApi | undefined;
  /** The examples of saved requests; without it Save as example and the Examples panel are not offered. */
  readonly examples?: ExamplesApi | undefined;
  /** The Trash button of the footer and its drawer; without it the button stays disabled. */
  readonly trash?: TrashSupport | undefined;
  /** The Cookies button of the footer and Manage Cookies; without it the button is not offered. */
  readonly cookies?: CookiesSupport | undefined;
  /** The Home page (recent work and quick actions); without it the Home button does nothing. */
  readonly home?: HomeSupport | undefined;
  /** The search box and find and replace; without it Ctrl or Cmd and K and Find and replace are not offered. */
  readonly search?: SearchSupport | undefined;
  /** The right sidebar, which shows the changelog of the selected collection. */
  readonly rail?: ReactNode;
  /** The Code panel of the right sidebar; without it the sidebar shows only `rail`. */
  readonly code?: { readonly api: SnippetApi } | undefined;
  /** The workspace requests are sent from and the history is listed for. */
  readonly workspaceId?: string | undefined;
  /** The variables of the workspace; without it undefined variables are not flagged and Set as variable is not offered. */
  readonly variables?: VariablesApi | undefined;
  /** The environments of the workspace: the selector, the sidebar panel, the globals and the quick look. */
  readonly environments?: EnvironmentSupport | undefined;
  /** The profile menu of a signed-in profile; without it (a guest) Sign in and Create profile are listed as unavailable. */
  readonly account?: AccountMenu | undefined;
  /** The tabs the profile had open; they are opened again instead of one new empty tab. */
  readonly initialLayout?: Layout | undefined;
  /** Called with the tabs whenever they change, so that the next sign-in can open them again. */
  readonly onLayoutChange?: ((layout: Layout) => void) | undefined;
}

const ELEMENT_TYPES = ['Collections', 'Environments', 'History'] as const;
const MORE_TYPES = ['Flows', 'Mock servers', 'APIs'] as const;

/** The History panel of the sidebar; a window without a history says so. */
function HistoryPane({
  api,
  workspaceId,
  refreshKey,
  onOpen,
}: {
  readonly api: HistoryApi | undefined;
  readonly workspaceId: string | undefined;
  readonly refreshKey: number;
  readonly onOpen: (entry: HistoryEntryView) => void;
}): ReactNode {
  const { t } = useI18n();
  if (api === undefined) return <p style={{ padding: 'var(--space-2)' }}>{t('common.nothingHereYet')}</p>;
  return (
    <HistoryPanel api={api} workspaceId={workspaceId ?? DEFAULT_WORKSPACE} refreshKey={refreshKey} onOpen={onOpen} />
  );
}

function Sidebar({
  elements,
  onOpen,
  collections,
  history,
  environments,
}: {
  readonly elements: readonly store.ElementRef[];
  readonly onOpen: (element: store.ElementRef) => void;
  readonly collections: ((open: (element: store.ElementRef) => void) => ReactNode) | undefined;
  readonly history: ReactNode;
  /** The Environments panel; without it the panel is empty. */
  readonly environments: ReactNode;
}): ReactNode {
  const { t } = useI18n();
  const [type, setType] = useState<string>(ELEMENT_TYPES[0]);
  const choose = (name: string): MenuItem => ({
    label: name,
    onSelect: () => {
      setType(name);
    },
  });
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap' }}>
        <div role="tablist" aria-label={t('sidebar.elementTypes')} style={{ display: 'flex', flexWrap: 'wrap' }}>
          {ELEMENT_TYPES.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={type === name}
              onClick={() => {
                setType(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <MenuButton label={t('sidebar.moreTypes')} items={MORE_TYPES.map(choose)}>
          {t('sidebar.more')}
        </MenuButton>
      </div>
      <div role="tabpanel" aria-label={type}>
        {type === 'Collections' && collections !== undefined ? (
          collections(onOpen)
        ) : type === 'History' ? (
          history
        ) : type === 'Environments' && environments !== null ? (
          environments
        ) : elements.length === 0 ? (
          <p style={{ padding: 'var(--space-2)' }}>{t('common.nothingHereYet')}</p>
        ) : (
          elements.map((element) => (
            <button
              key={element.elementId}
              type="button"
              onClick={() => {
                onOpen(element);
              }}
            >
              {element.method} {element.title}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function Header({
  banner,
  chip,
  onHome,
  onNew,
  onSearch,
  profileItems,
  environment,
}: {
  readonly environment: ReactNode;
  readonly banner: ReactNode;
  readonly chip: ReactNode;
  readonly onHome: () => void;
  readonly onNew: () => void;
  /** Opens the search box; the box of the header only opens it. */
  readonly onSearch: (() => void) | undefined;
  readonly profileItems: readonly MenuItem[];
}): ReactNode {
  const { t } = useI18n();
  const later = (label: string): MenuItem => ({ label, disabled: true });
  const searchTitle = useCommandTitle('search', t('header.search'));
  return (
    <>
      <button type="button" aria-label={t('header.back')} disabled>
        ←
      </button>
      <button type="button" aria-label={t('header.forward')} disabled>
        →
      </button>
      <button type="button" onClick={onHome}>
        {t('header.home')}
      </button>
      <button type="button" onClick={onNew}>
        {t('header.new')}
      </button>
      <button type="button" aria-label={t('header.workspaceSwitcher')} disabled>
        {t('header.myWorkspace')}
      </button>
      <input
        type="search"
        aria-label={t('header.search')}
        title={searchTitle}
        placeholder={t('header.search')}
        readOnly
        onClick={onSearch}
      />
      {environment}
      <MenuButton label={t('header.profileMenu')} items={profileItems}>
        {t('header.profile')}
      </MenuButton>
      <MenuButton label={t('header.settingsMenu')} items={[later(t('header.settings'))]}>
        {t('header.settings')}
      </MenuButton>
      {chip}
      {banner}
    </>
  );
}

function CloseQuestion({
  title,
  onAnswer,
}: {
  readonly title: string;
  readonly onAnswer: (a: store.CloseAnswer) => void;
}): ReactNode {
  const { t } = useI18n();
  return <SavePrompt title={t('tabs.saveChangesTitle', { title })} onAnswer={onAnswer} />;
}

function TabSearch({
  state,
  onPick,
  onClose,
}: {
  readonly state: store.TabState;
  readonly onPick: (id: string) => void;
  readonly onClose: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  return (
    <Dialog title={t('tabs.searchTitle')} onEscape={onClose}>
      <input
        type="search"
        aria-label={t('tabs.searchTitle')}
        data-autofocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <ul aria-label={t('tabs.matchingTabs')}>
        {store.searchTabs(state, query).map((tab) => (
          <li key={tab.id}>
            <button
              type="button"
              onClick={() => {
                onPick(tab.id);
                onClose();
              }}
            >
              {tab.method} {tab.title}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function Conflict({ onChoose }: { readonly onChoose: (choice: store.ConflictChoice | 'compare') => void }): ReactNode {
  const { t } = useI18n();
  return (
    <section aria-label={t('tabs.conflictLabel')}>
      <span>{t('tabs.conflictMessage')}</span>
      {(
        [
          ['Keep mine', 'keepMine'],
          ['Take theirs', 'takeTheirs'],
          ['Compare', 'compare'],
        ] as const
      ).map(([label, choice]) => (
        <button
          key={choice}
          type="button"
          onClick={() => {
            onChoose(choice);
          }}
        >
          {label}
        </button>
      ))}
    </section>
  );
}

/** Save, Save As and Autosave of the open request, with the path of the saved request. */
function RequestToolbar({
  path,
  autosave,
  onAutosave,
  onSave,
  onSaveAs,
}: {
  readonly path: readonly string[];
  readonly autosave: boolean;
  readonly onAutosave: (on: boolean) => void;
  readonly onSave: () => void;
  readonly onSaveAs: () => void;
}): ReactNode {
  const { t } = useI18n();
  const saveTitle = useCommandTitle('saveRequest', t('action.save'));
  const saveAsTitle = useCommandTitle('saveRequestAs', t('action.saveAs'));
  return (
    <div role="toolbar" aria-label={t('request.actions')}>
      {path.length === 0 ? null : (
        <nav aria-label={t('request.path')}>
          {path.map((name, index) => (
            <span key={`${name}-${String(index)}`}>
              {index === 0 ? '' : ' / '}
              {name}
            </span>
          ))}
        </nav>
      )}
      <button type="button" title={saveTitle} onClick={onSave}>
        {t('action.save')}
      </button>
      <button type="button" title={saveAsTitle} onClick={onSaveAs}>
        {t('action.saveAs')}
      </button>
      <label>
        <input
          type="checkbox"
          checked={autosave}
          onChange={(event) => {
            onAutosave(event.target.checked);
          }}
        />
        {t('request.autosave')}
      </label>
    </div>
  );
}

/** The toolbar of the open request, when saving is available. */
function SaveBar({
  saved,
  tab,
  enabled,
}: {
  readonly saved: SavedRequests;
  readonly tab: store.Tab | undefined;
  readonly enabled: boolean;
}): ReactNode {
  if (tab === undefined || !enabled) return null;
  return (
    <RequestToolbar
      path={saved.breadcrumb(tab.elementId)}
      autosave={saved.autosave}
      onAutosave={saved.setAutosave}
      onSave={() => {
        saved.save(tab);
      }}
      onSaveAs={() => {
        saved.saveAs(tab);
      }}
    />
  );
}

/** The documentation and the information of the open request, once it is saved. */
function DetailsBar({ saved, tab }: { readonly saved: SavedRequests; readonly tab: store.Tab | undefined }): ReactNode {
  const id = tab?.elementId;
  const details = id === undefined ? undefined : saved.details(id);
  if (id === undefined || details === undefined) return null;
  return (
    <RequestDetails
      key={id}
      description={details.description}
      info={details.info}
      onDescription={(text) => {
        saved.setDescription(id, text);
      }}
    />
  );
}

/** What the response of a tab needs from the window. */
interface ResponseSources {
  readonly api: ExecutionApi;
  readonly engine: Engine;
  readonly onOpenLink: (url: string) => void;
  readonly onOpenConsole?: (() => void) | undefined;
  /** The history of the window: it offers Compare with previous on a response. */
  readonly compare?: { readonly api: HistoryApi; readonly workspaceId: string } | undefined;
}

/** The execution API and the engine of the window, with the defaults of a window that has neither. */
function responseSources(
  execution: ExecutionApi | undefined,
  engine: Engine | undefined,
  onOpenLink: (url: string) => void,
  onOpenConsole: (() => void) | undefined,
): ResponseSources {
  return { api: execution ?? unavailableExecution, engine: engine ?? localEngine, onOpenLink, onOpenConsole };
}

/** Compare with previous needs the history of the window and the workspace the request is sent from. */
function compareSource(history: HistoryApi | undefined, workspaceId: string | undefined): ResponseSources['compare'] {
  return history === undefined ? undefined : { api: history, workspaceId: workspaceId ?? DEFAULT_WORKSPACE };
}

function TabPanel({
  tab,
  request,
  customMethods,
  onChange,
  onRememberMethod,
  run,
  onSend,
  onCancel,
  onClear,
  onResolve,
  presets,
  chooseFiles,
  responses,
  onSaveAsExample,
  variables,
  workspaceId,
  environmentId,
}: {
  readonly variables?: VariablesApi | undefined;
  readonly workspaceId?: string | undefined;
  /** The environment the selector holds, so the undefined variables are checked against it. */
  readonly environmentId?: string | undefined;
  readonly tab: store.Tab;
  readonly request: HttpRequest;
  readonly customMethods: readonly string[];
  readonly onChange: (request: HttpRequest) => void;
  readonly onRememberMethod: (method: string) => void;
  readonly run: RunState;
  readonly onSend: (download: boolean, request?: HttpRequest) => void;
  readonly onCancel: () => void;
  readonly onClear: () => void;
  readonly onResolve: (choice: store.ConflictChoice) => void;
  readonly presets?: PresetsApi | undefined;
  readonly chooseFiles: (multiple: boolean) => Promise<readonly string[]>;
  readonly responses: ResponseSources;
  readonly onSaveAsExample?: ((response: ResponseView, body: string) => void) | undefined;
}): ReactNode {
  const where = { workspaceId, elementId: tab.elementId, environmentId };
  const create = useCreateVariable(variables, where);
  return (
    <div role="tabpanel" aria-label={tab.title}>
      {tab.conflict ? (
        <Conflict
          onChoose={(choice) => {
            if (choice !== 'compare') onResolve(choice);
          }}
        />
      ) : null}
      <ResponseLayout
        run={run}
        api={responses.api}
        engine={responses.engine}
        verifyTls={request.verifyTls}
        requestUrl={urlToSend(request)}
        onClear={onClear}
        onDisableVerification={() => {
          const changed = withVerifyTls(request, false);
          onChange(changed);
          onSend(false, changed);
        }}
        onOpenLink={responses.onOpenLink}
        onOpenConsole={responses.onOpenConsole}
        onSaveAsExample={onSaveAsExample}
        actionsExtra={
          responses.compare === undefined ? undefined : (
            <ComparePrevious
              api={responses.compare.api}
              workspaceId={responses.compare.workspaceId}
              method={request.method}
              url={urlToSend(request)}
            />
          )
        }
        onSetAsVariable={
          variables === undefined
            ? undefined
            : (text) => {
                create.open({ name: '', value: text });
              }
        }
      >
        <RequestEditor
          request={request}
          customMethods={customMethods}
          onChange={onChange}
          onRememberMethod={onRememberMethod}
          run={run}
          onSend={onSend}
          onCancel={onCancel}
          presets={presets}
          chooseFiles={chooseFiles}
          authTarget={{ elementId: tab.elementId, workspaceId }}
          variables={
            variables === undefined
              ? undefined
              : {
                  api: variables,
                  where,
                  refreshKey: create.created,
                  onCreate: (name) => {
                    create.open({ name, value: '' });
                  },
                  onSetAsVariable: (text) => {
                    create.open({ name: '', value: text });
                  },
                }
          }
        />
      </ResponseLayout>
      {create.dialog}
    </div>
  );
}

function menus(
  state: store.TabState,
  apply: (change: (s: store.TabState) => store.TabState) => void,
): { overflow: MenuItem[]; context: (id: string) => MenuItem[] } {
  const active = state.activeId ?? '';
  const item = (label: string, change: (s: store.TabState) => store.TabState, shortcut?: string): MenuItem => ({
    label,
    ...(shortcut === undefined ? {} : { shortcut }),
    onSelect: () => {
      apply(change);
    },
  });
  return {
    overflow: [
      ...(state.recentlyClosed.length === 0
        ? [{ label: 'Recently Closed Tabs', disabled: true as const }]
        : state.recentlyClosed.map((tab, index) => item(`Reopen ${tab.title}`, (s) => store.reopenClosed(s, index)))),
      item('Duplicate', (s) => store.duplicate(s, active)),
      item('Close', (s) => store.close(s, active), 'Ctrl+W'),
      item('Force Close', (s) => store.close(s, active, true), 'Ctrl+Alt+W'),
      item('Close All but Selected', (s) => store.closeOthers(s, active)),
      item('Close All', (s) => store.closeAll(s)),
      item('Force Close All', (s) => store.closeAll(s, true)),
    ],
    context: (id) => [
      item('Duplicate', (s) => store.duplicate(s, id)),
      item('Close', (s) => store.close(s, id)),
      item('Close others', (s) => store.closeOthers(s, id)),
      item('Close to the right', (s) => store.closeToTheRight(s, id)),
      item('Close all', (s) => store.closeAll(s)),
      { label: 'Copy link', disabled: true },
      { label: 'Reveal in sidebar', disabled: true },
    ],
  };
}

/** The saved element a tab shows; none for a tab that is not a saved request. */
/** The request of the open tab: its draft, or the new request the tab starts with; none without a tab. */
function activeRequest(
  tab: store.Tab | undefined,
  drafts: Readonly<Record<string, HttpRequest>>,
): HttpRequest | undefined {
  return tab === undefined ? undefined : (drafts[tab.id] ?? requestOfTab(tab));
}

function elementOfTab(state: store.TabState, tabId: string | undefined): string | undefined {
  return state.tabs.find((tab) => tab.id === tabId)?.elementId;
}

/** What New > item does: a collection is created in the sidebar, anything else opens a new request tab. */
function chooseNewItem(id: string, createCollection: (() => void) | undefined, openRequest: () => void): void {
  if (id === 'collection' && createCollection !== undefined) createCollection();
  else openRequest();
}

/** The request an example is tried with: the request of the example, named after it. */
function requestOfExample(example: { readonly title: string; readonly request: string }): HttpRequest {
  return withName(parseSavedRequest(example.request) ?? newHttpRequest(), example.title);
}

/** The first-start coach mark for the search shortcut; nothing while it is dismissed or the search has no shortcut. */
function SearchCoach({
  coach,
  shortcut,
}: {
  readonly coach: MainWindowProps['coach'];
  readonly shortcut: string | undefined;
}): ReactNode {
  const { t } = useI18n();
  if (coach?.visible !== true || shortcut === undefined) return null;
  return (
    <CoachMark message={t('coach.search', { shortcut })} dismissLabel={t('coach.dismiss')} onDismiss={coach.dismiss} />
  );
}

/** The main window: header, sidebar, tabs with their menus and shortcuts, right rail and footer. */
export function MainWindow({
  banner,
  chip,
  sessionLabel = 'Guest session',
  extraFooter,
  elements = [],
  onExternalChange,
  methods,
  workspaces,
  execution,
  engine,
  presets,
  collections,
  collectionPage,
  saving,
  onCreateCollection,
  shortcuts,
  onOpenSettings,
  coach,
  history,
  requestConsole,
  examples,
  trash,
  cookies,
  home: homeSupport,
  rail,
  code,
  search,
  workspaceId,
  variables,
  environments: environmentSupport,
  account,
  initialLayout,
  onLayoutChange,
}: MainWindowProps): ReactNode {
  const { t } = useI18n();
  const [initial] = useState(() => startWindow(initialLayout));
  const [state, setState] = useState<store.TabState>(initial.tabs);
  const [sizes, setSizes] = useState<LayoutSizes>(defaultSizes);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [palette, setPalette] = useState(false);
  const env = useEnvironments(environmentSupport, workspaceId, elementOfTab(state, state.activeId));
  const requestConsoleDrawer = useConsoleDrawer(requestConsole);
  const trashDrawer = useTrashDrawer(trash);
  const cookiesDialog = useCookiesDialog(cookies);
  const finder = useSearchPanels(search, workspaceId);
  const commands = footerCommands({
    console: requestConsoleDrawer.handler,
    trash: trashDrawer.handler,
    cookies: cookiesDialog.handler,
    ...extraFooter,
    ...env.commands,
    ...finder.footer,
  });
  const compact = useCompact();
  const apply = (change: (s: store.TabState) => store.TabState): void => {
    setState(change);
  };
  useEffect(
    () =>
      onExternalChange?.((elementId) => {
        apply((s) => store.externalChange(s, elementId));
      }),
    [onExternalChange],
  );
  const { drafts, customMethods, changeDraft, rememberMethod, loadDraft } = useDrafts(apply, methods, initial.drafts);
  const saved = useSavedRequests({
    support: saving,
    state,
    apply,
    drafts,
    requestOf: (tab) => drafts[tab.id] ?? requestOfTab(tab),
    loadDraft,
  });
  useEffect(() => {
    onLayoutChange?.(layoutOf(state, drafts, undefined, true));
  }, [state, drafts, onLayoutChange]);
  const signOut = useSignOut(state, drafts, account);
  const executions = useExecutions(
    execution,
    workspaceId,
    (tabId) => elementOfTab(state, tabId),
    () => env.selectedId,
  );
  /** A link in a response opens as a new GET request in a new tab. */
  const openLink = (url: string): void => {
    const next = store.openNew(state);
    apply(() => next);
    changeDraft(String(next.activeId), withUrl(newHttpRequest(), url));
  };
  /** A history entry opens in a new tab with the request as it was sent and its stored response. */
  const openHistory = (entry: HistoryEntryView): void => {
    void history?.open(entry.id).then((opened) => {
      if (opened === undefined) return;
      const next = store.openNew(state);
      apply(() => next);
      const tabId = String(next.activeId);
      changeDraft(tabId, requestFromSent(opened.request));
      executions.restore(tabId, opened.result);
    });
  };
  /** Try: the request of an example opens in a new tab, named after the example, and is sent. */
  const tryExample = (example: { readonly title: string; readonly request: string }): void => {
    const request = requestOfExample(example);
    const next = store.openNew(state);
    apply(() => next);
    const tabId = String(next.activeId);
    changeDraft(tabId, request);
    executions.send(tabId, request, false);
  };
  const exampleSupport = useExamples({
    api: examples,
    customMethods,
    onRememberMethod: rememberMethod,
    presets,
    chooseFiles: executions.chooseFiles,
    onTry: tryExample,
  });
  const fileActions = useMemo(() => ({ embedFiles: executions.embedFiles }), [executions.embedFiles]);
  const menu = menus(state, apply);
  const active = state.tabs.find((tab) => tab.id === state.activeId);
  const home = useHome(homeSupport, active !== undefined, executions.finished, {
    openRequest: (element) => {
      apply((s) => store.openPreview(s, element));
    },
    newRequest: () => {
      apply(store.openNew);
    },
    newCollection: onCreateCollection,
  });
  const keys = useWindowShortcuts({
    shortcuts,
    apply,
    active,
    send: (tab) => {
      if (executions.runOf(tab.id).status === 'sending') return;
      executions.send(tab.id, drafts[tab.id] ?? requestOfTab(tab), false);
    },
    save: saved.save,
    saveAs: saved.saveAs,
    searchTabs: () => {
      setSearching(true);
    },
    openPalette: () => {
      setPalette(true);
    },
    toggleSidebar: () => {
      setSidebarVisible((visible) => !visible);
    },
    console: requestConsoleDrawer.handler,
    openSettings: onOpenSettings,
    newCollection: onCreateCollection,
    search: finder.openSearch,
    findAndReplace: finder.openFind,
  });
  const everyCommand = paletteCommands(keys.actions, keys.config.bindings, commands);
  const hints = useMemo(
    () => shortcutHints(keys.config.enabled, keys.config.bindings),
    [keys.config.enabled, keys.config.bindings],
  );
  const pending = state.tabs.find((tab) => tab.id === state.pendingClose);
  return (
    <ShortcutHintsProvider hints={hints}>
      <PinChanged.Provider value={env.onPinChanged}>
        <FileActionsProvider value={fileActions}>
          <div {...env.frame}>
            {env.bar}
            <AppShell
              header={
                <Header
                  banner={banner}
                  chip={chip}
                  onHome={home.open}
                  onNew={() => {
                    setCreating(true);
                  }}
                  onSearch={finder.openSearch}
                  profileItems={profileItems(account, signOut.request)}
                  environment={env.selector}
                />
              }
              sidebar={
                sidebarVisible ? (
                  <Sidebar
                    elements={elements}
                    collections={collections}
                    environments={env.pane}
                    history={
                      <HistoryPane
                        api={history}
                        workspaceId={workspaceId}
                        refreshKey={executions.finished}
                        onOpen={openHistory}
                      />
                    }
                    onOpen={(e) => {
                      home.close();
                      apply((s) => store.openPreview(s, e));
                    }}
                  />
                ) : null
              }
              sidebarWidth={sidebarVisible ? sizes.leftSidebar : 0}
              railWidth={sizes.rightRail}
              onResizeSidebar={(delta) => {
                setSizes((current) => resize(current, 'leftSidebar', delta));
              }}
              onResizeRail={(delta) => {
                setSizes((current) => resize(current, 'rightRail', delta));
              }}
              workbench={
                <>
                  <Tabs
                    tabs={state.tabs}
                    activeId={state.activeId}
                    compact={compact}
                    onSelect={(id) => {
                      home.close();
                      apply((s) => store.select(s, id));
                    }}
                    onNew={() => {
                      home.close();
                      apply(store.openNew);
                    }}
                    onClose={(id) => {
                      apply((s) => store.close(s, id));
                    }}
                    onReorder={(from, to) => {
                      apply((s) => store.reorder(s, from, to));
                    }}
                    overflowItems={menu.overflow}
                    contextItems={menu.context}
                  />
                  <SaveBar saved={saved} tab={active} enabled={saving !== undefined} />
                  <HomeOr page={home.page}>
                    {active === undefined ? null : (
                      <TabPanel
                        tab={active}
                        request={drafts[active.id] ?? requestOfTab(active)}
                        customMethods={customMethods}
                        onChange={(request) => {
                          changeDraft(active.id, request);
                        }}
                        onRememberMethod={rememberMethod}
                        run={executions.runOf(active.id)}
                        onSend={(download, changed) => {
                          executions.send(active.id, changed ?? drafts[active.id] ?? requestOfTab(active), download);
                        }}
                        onCancel={() => {
                          executions.cancel(active.id);
                        }}
                        onClear={() => {
                          executions.clear(active.id);
                        }}
                        onResolve={(choice) => {
                          apply((s) => store.resolveConflict(s, active.id, choice));
                        }}
                        presets={presets}
                        chooseFiles={executions.chooseFiles}
                        responses={{
                          ...responseSources(execution, engine, openLink, requestConsoleDrawer.open),
                          compare: compareSource(history, workspaceId),
                        }}
                        onSaveAsExample={exampleSupport.saverFor(active, drafts)}
                        variables={variables}
                        workspaceId={workspaceId}
                        environmentId={env.selectedId}
                      />
                    )}
                  </HomeOr>
                  {exampleSupport.notice}
                  <DetailsBar saved={saved} tab={active} />
                  <SearchCoach coach={coach} shortcut={hints.get('search')} />
                  {exampleSupport.panel(active)}
                  {collectionPage}
                  {workspaces}
                  {requestConsoleDrawer.drawer(executions.finished)}
                  {trashDrawer.drawer}
                  {cookiesDialog.dialog}
                </>
              }
              rail={
                <CodeRail
                  code={code}
                  request={activeRequest(active, drafts)}
                  origin={{
                    workspaceId,
                    elementId: elementOfTab(state, state.activeId),
                    environmentId: env.selectedId,
                  }}
                  onOpenLink={openLink}
                  onOpen={() => {
                    setSizes((current) => ({
                      ...current,
                      rightRail: Math.max(current.rightRail, LIMITS.rightRail.max),
                    }));
                  }}
                >
                  {rail}
                </CodeRail>
              }
              footer={
                <>
                  <button
                    type="button"
                    aria-pressed={sidebarVisible}
                    aria-label={t('footer.toggleSidebar')}
                    title={commandTitle(hints, 'toggleSidebar', t('footer.toggleSidebar'))}
                    onClick={() => {
                      setSidebarVisible(!sidebarVisible);
                    }}
                  >
                    ☰
                  </button>
                  <FooterItems commands={commands} />
                  <span style={{ flex: 1 }} />
                  <span>{sessionLabel}</span>
                </>
              }
            />
            {pending === undefined ? null : (
              <CloseQuestion
                title={pending.title}
                onAnswer={(answer) => {
                  if (answer === 'save' && saving !== undefined) saved.save(pending, true);
                  apply((s) => store.answerClose(s, answer === 'save' && saving !== undefined ? 'cancel' : answer));
                }}
              />
            )}
            {signOut.question}
            {saved.dialog}
            <PaletteHost
              open={palette}
              commands={everyCommand}
              onClose={() => {
                setPalette(false);
              }}
            />
            {creating ? (
              <NewDialog
                onChoose={(id) => {
                  setCreating(false);
                  chooseNewItem(id, onCreateCollection, () => {
                    apply(store.openNew);
                  });
                }}
                onClose={() => {
                  setCreating(false);
                }}
              />
            ) : null}
            {searching ? (
              <TabSearch
                state={state}
                onPick={(id) => {
                  apply((s) => store.select(s, id));
                }}
                onClose={() => {
                  setSearching(false);
                }}
              />
            ) : null}
            <SearchLayer
              support={search}
              workspaceId={workspaceId}
              openers={finder}
              commands={everyCommand}
              tabs={state.tabs}
              onOpenRequest={(element) => {
                home.close();
                apply((s) => store.openPreview(s, element));
              }}
              onReplaced={saved.reloadClean}
            />
            {env.dialogs}
            <ProtectionLayer prompt={executions.protection} onAnswer={executions.answerProtection} />
          </div>
        </FileActionsProvider>
      </PinChanged.Provider>
    </ShortcutHintsProvider>
  );
}
