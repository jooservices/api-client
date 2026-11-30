import { useI18n } from '@api-client/ui';
import { useEffect, useState, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { FooterHandler } from '../../shell/footer-commands.js';
import type { ChangeOutcome, EnvironmentsApi, EnvironmentView, Pin, VariableRow } from './api.js';
import { colorOf } from './colors.js';
import { EnvironmentEditor, GlobalsEditor, PROTECTED_COLOR, QuickLook } from './environment-parts.js';
import { EnvironmentSelector, EnvironmentsPane } from './environment-views.js';

export interface EnvironmentSupport {
  readonly api: EnvironmentsApi;
}

/** What the window puts around its content: the colour of the active environment as a border. */
interface EnvironmentFrame {
  readonly 'data-environment-color': string;
  /** "true" while the environment the requests use is protected: the window has a red frame. */
  readonly 'data-environment-protected': string;
  readonly style: CSSProperties;
}

export interface EnvironmentsUi {
  /** The environment the selector holds; the main process lets the pin of the collection take its place. */
  readonly selectedId: string | undefined;
  /** The border for the workbench, in the colour of the environment the requests use (red when it is protected). */
  readonly frame: EnvironmentFrame;
  /** The bar that says the active environment is protected; nothing otherwise. */
  readonly bar: ReactNode;
  readonly selector: ReactNode;
  /** The Environments panel of the sidebar. */
  readonly pane: ReactNode;
  /** The editors and the quick look when they are open. */
  readonly dialogs: ReactNode;
  /** The footer commands of this feature. */
  readonly commands: { readonly globals?: FooterHandler };
  /** Tells the window that a pin changed so the selector shows the right environment. */
  readonly onPinChanged: () => void;
  /** The environments, for the pin selector of a collection. */
  readonly environments: readonly EnvironmentView[];
}

const PROBLEMS: Readonly<Record<string, string>> = {
  NAME_INVALID: 'The name cannot be empty or longer than 100 characters.',
  NAME_TAKEN: 'An environment with this name exists.',
  NOT_FOUND: 'This environment no longer exists.',
  COLOR_INVALID: 'This colour is not available.',
};

const reason = (problem: string): string => PROBLEMS[problem] ?? 'The change could not be made.';

const frameOf = (color: string | undefined, guarded: boolean): EnvironmentFrame => ({
  'data-environment-color': color ?? 'none',
  'data-environment-protected': guarded ? 'true' : 'false',
  style: {
    height: '100%',
    boxSizing: 'border-box',
    ...(guarded
      ? {
          border: `4px solid ${String(PROTECTED_COLOR)}`,
          display: 'grid',
          gridTemplateRows: 'auto minmax(0, 1fr)',
        }
      : color === undefined
        ? {}
        : { borderTop: `3px solid ${color}` }),
  },
});

/** The bar over the window while a protected environment is active. */
function ProtectedBar({ name }: { readonly name: string }): ReactNode {
  const { t } = useI18n();
  return (
    <div
      role="status"
      aria-label={t('env.protectedBarAria')}
      style={{ background: PROTECTED_COLOR, color: '#ffffff', padding: '2px var(--space-4)', fontWeight: 600 }}
    >
      {t('env.protectedBarText', { name })}
    </div>
  );
}

const INERT: EnvironmentsUi = {
  selectedId: undefined,
  frame: frameOf(undefined, false),
  bar: null,
  selector: null,
  pane: null,
  dialogs: null,
  commands: {},
  onPinChanged: () => undefined,
  environments: [],
};

/** Everything the environments of a window remember: what the main process listed and what is open. */
interface State {
  readonly environments: readonly EnvironmentView[];
  readonly setEnvironments: Dispatch<SetStateAction<readonly EnvironmentView[]>>;
  readonly selectedId: string | undefined;
  readonly setSelectedId: Dispatch<SetStateAction<string | undefined>>;
  readonly pin: Pin | undefined;
  readonly bumpPins: () => void;
  readonly editingId: string | undefined;
  readonly setEditingId: Dispatch<SetStateAction<string | undefined>>;
  readonly quickLook: boolean;
  readonly setQuickLook: Dispatch<SetStateAction<boolean>>;
  readonly globalsOpen: boolean;
  readonly setGlobalsOpen: Dispatch<SetStateAction<boolean>>;
  readonly globals: readonly VariableRow[];
  readonly setGlobals: Dispatch<SetStateAction<readonly VariableRow[]>>;
  readonly problem: string | undefined;
  readonly setProblem: Dispatch<SetStateAction<string | undefined>>;
}

/** The state and the reads of the environments; the reads wait until there is an api and a workspace. */
function useEnvironmentState(
  api: EnvironmentsApi | undefined,
  workspaceId: string | undefined,
  activeElementId: string | undefined,
): State {
  const [environments, setEnvironments] = useState<readonly EnvironmentView[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [pin, setPin] = useState<Pin | undefined>(undefined);
  const [pins, setPins] = useState(0);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [quickLook, setQuickLook] = useState(false);
  const [globalsOpen, setGlobalsOpen] = useState(false);
  const [globals, setGlobals] = useState<readonly VariableRow[]>([]);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (api === undefined || workspaceId === undefined) return;
    let current = true;
    void api.list(workspaceId).then((list) => {
      if (current) setEnvironments(list);
    });
    return () => {
      current = false;
    };
  }, [api, workspaceId]);
  useEffect(() => {
    if (api === undefined || activeElementId === undefined) return;
    let current = true;
    void api.pinOf(activeElementId).then((found) => {
      if (current) setPin(found);
    });
    return () => {
      current = false;
    };
  }, [api, activeElementId, pins]);
  return {
    environments,
    setEnvironments,
    selectedId,
    setSelectedId,
    pin,
    bumpPins: () => {
      setPins((count) => count + 1);
    },
    editingId,
    setEditingId,
    quickLook,
    setQuickLook,
    globalsOpen,
    setGlobalsOpen,
    globals,
    setGlobals,
    problem,
    setProblem,
  };
}

/** What the builders below need: the api, the workspace, the state and the environment the requests use. */
interface Context {
  readonly api: EnvironmentsApi;
  readonly workspaceId: string;
  readonly state: State;
  readonly effectiveId: string | undefined;
  readonly effective: EnvironmentView | undefined;
}

/** Keeps the list of a change that was made and answers why a change was refused. */
function applied({ state }: Context, outcome: ChangeOutcome): string | undefined {
  if (!outcome.ok) return reason(outcome.problem);
  state.setEnvironments(outcome.environments);
  return undefined;
}

async function loadGlobals({ api, workspaceId, state }: Context): Promise<void> {
  const outcome = await api.table({ scope: 'global', workspaceId }, 'get');
  if (outcome.ok) state.setGlobals(outcome.variables);
}

async function saveGlobals(
  { api, workspaceId, state }: Context,
  variables: readonly VariableRow[],
): Promise<string | undefined> {
  const outcome = await api.saveTable({ scope: 'global', workspaceId }, variables);
  if (outcome.ok) state.setGlobals(outcome.variables);
  return outcome.ok ? undefined : outcome.problem;
}

async function globalsAction({ api, workspaceId, state }: Context, action: 'persistAll' | 'resetAll'): Promise<void> {
  const outcome = await api.table({ scope: 'global', workspaceId }, action);
  if (outcome.ok) state.setGlobals(outcome.variables);
}

const saveEnvironment =
  (context: Context, id: string) =>
  async (variables: readonly VariableRow[]): Promise<string | undefined> => {
    const outcome = await context.api.change({ action: 'saveVariables', id, variables: [...variables] });
    return outcome.ok ? applied(context, outcome) : outcome.problem;
  };

/** The editors and the quick look that are open. */
function Dialogs({ context }: { readonly context: Context }): ReactNode {
  const { api, state, effective } = context;
  const editing = state.environments.find((environment) => environment.id === state.editingId);
  return (
    <>
      {editing === undefined ? null : (
        <EnvironmentEditor
          environment={editing}
          onRename={async (name) => applied(context, await api.change({ action: 'rename', id: editing.id, name }))}
          onColor={(color) => {
            void api.change({ action: 'color', id: editing.id, color }).then((outcome) => {
              state.setProblem(applied(context, outcome));
            });
          }}
          onProtected={(value) => {
            void api.change({ action: 'protected', id: editing.id, value }).then((outcome) => {
              state.setProblem(applied(context, outcome));
            });
          }}
          onSave={saveEnvironment(context, editing.id)}
          onPersistAll={async () => {
            applied(context, await api.change({ action: 'persistAll', id: editing.id }));
          }}
          onResetAll={async () => {
            applied(context, await api.change({ action: 'resetAll', id: editing.id }));
          }}
          onClose={() => {
            state.setEditingId(undefined);
          }}
        />
      )}
      {state.globalsOpen ? (
        <GlobalsEditor
          variables={state.globals}
          onSave={(variables) => saveGlobals(context, variables)}
          onPersistAll={() => globalsAction(context, 'persistAll')}
          onResetAll={() => globalsAction(context, 'resetAll')}
          onClose={() => {
            state.setGlobalsOpen(false);
          }}
        />
      ) : null}
      {state.quickLook ? (
        <QuickLook
          environment={
            effective === undefined ? undefined : { view: effective, onSave: saveEnvironment(context, effective.id) }
          }
          globals={state.globals}
          onSaveGlobals={(variables) => saveGlobals(context, variables)}
          onClose={() => {
            state.setQuickLook(false);
          }}
        />
      ) : null}
    </>
  );
}

/** The Environments panel of the sidebar, wired to the api. */
function Pane({ context }: { readonly context: Context }): ReactNode {
  const { api, workspaceId, state, effectiveId } = context;
  return (
    <EnvironmentsPane
      environments={state.environments}
      activeId={effectiveId}
      problem={state.problem}
      onCreate={(name) => {
        void api.change({ action: 'create', workspaceId, name }).then((outcome) => {
          state.setProblem(applied(context, outcome));
          if (outcome.ok && outcome.changedId !== undefined) state.setEditingId(outcome.changedId);
        });
      }}
      onActivate={state.setSelectedId}
      onEdit={state.setEditingId}
      onDuplicate={(id) => {
        void api.change({ action: 'duplicate', id }).then((outcome) => {
          state.setProblem(applied(context, outcome));
        });
      }}
      onDelete={(id) => {
        void api.change({ action: 'remove', id }).then((outcome) => {
          state.setProblem(applied(context, outcome));
          if (outcome.ok) state.setSelectedId((current) => (current === id ? undefined : current));
        });
      }}
    />
  );
}

/** The environments of the open workspace, the selected one, and the editors; inert without support or a workspace. */
export function useEnvironments(
  support: EnvironmentSupport | undefined,
  workspaceId: string | undefined,
  activeElementId: string | undefined,
): EnvironmentsUi {
  const state = useEnvironmentState(support?.api, workspaceId, activeElementId);
  if (support === undefined || workspaceId === undefined) return INERT;
  const effectiveId =
    activeElementId === undefined || state.pin === undefined ? state.selectedId : state.pin.environmentId;
  const effective = state.environments.find((environment) => environment.id === effectiveId);
  const context: Context = { api: support.api, workspaceId, state, effectiveId, effective };
  return {
    selectedId: state.selectedId,
    frame: frameOf(effective === undefined ? undefined : colorOf(effective.color), effective?.protected === true),
    bar: effective?.protected === true ? <ProtectedBar name={effective.name} /> : null,
    environments: state.environments,
    onPinChanged: state.bumpPins,
    selector: (
      <EnvironmentSelector
        environments={state.environments}
        effectiveId={effectiveId}
        pin={state.pin}
        onSelect={state.setSelectedId}
        onQuickLook={() => {
          void loadGlobals(context).then(() => {
            state.setQuickLook(true);
          });
        }}
      />
    ),
    pane: <Pane context={context} />,
    dialogs: <Dialogs context={context} />,
    commands: {
      globals: {
        pressed: state.globalsOpen,
        run: () => {
          void loadGlobals(context).then(() => {
            state.setGlobalsOpen(true);
          });
        },
      },
    },
  };
}
