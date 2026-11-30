import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { FooterHandler } from '../../shell/footer-commands.js';
import type { ChangeOutcome, EnvironmentsApi, EnvironmentView, Pin, VariableRow } from './api.js';
import { colorOf } from './colors.js';
import { EnvironmentEditor, GlobalsEditor, QuickLook } from './environment-parts.js';
import { EnvironmentSelector, EnvironmentsPane } from './environment-views.js';

export interface EnvironmentSupport {
  readonly api: EnvironmentsApi;
}

export interface EnvironmentsUi {
  /** The environment the selector holds; the main process lets the pin of the collection take its place. */
  readonly selectedId: string | undefined;
  /** The colour of the environment the requests use, for the border of the workbench. */
  readonly borderColor: string | undefined;
  readonly selector: ReactNode;
  /** The Environments panel of the sidebar. */
  readonly pane: ReactNode;
  /** The editors and the quick look when they are open. */
  readonly dialogs: ReactNode;
  readonly globals: FooterHandler | undefined;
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

/** The environments of the open workspace, the selected one, and the editors; inert without support or a workspace. */
export function useEnvironments(
  support: EnvironmentSupport | undefined,
  workspaceId: string | undefined,
  activeElementId: string | undefined,
): EnvironmentsUi {
  const api = support?.api;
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
  const loadGlobals = useCallback(async (): Promise<void> => {
    if (api === undefined || workspaceId === undefined) return;
    const outcome = await api.table({ scope: 'global', workspaceId }, 'get');
    if (outcome.ok) setGlobals(outcome.variables);
  }, [api, workspaceId]);
  const apply = useCallback((outcome: ChangeOutcome): string | undefined => {
    if (!outcome.ok) return reason(outcome.problem);
    setEnvironments(outcome.environments);
    return undefined;
  }, []);
  if (api === undefined || workspaceId === undefined) {
    return {
      selectedId: undefined,
      borderColor: undefined,
      selector: null,
      pane: null,
      dialogs: null,
      globals: undefined,
      onPinChanged: () => undefined,
      environments: [],
    };
  }
  const effectiveId = activeElementId === undefined || pin === undefined ? selectedId : pin.environmentId;
  const effective = environments.find((environment) => environment.id === effectiveId);
  const editing = environments.find((environment) => environment.id === editingId);
  const saveEnvironment =
    (id: string) =>
    async (variables: readonly VariableRow[]): Promise<string | undefined> => {
      const outcome = await api.change({ action: 'saveVariables', id, variables: [...variables] });
      return outcome.ok ? apply(outcome) : outcome.problem;
    };
  const saveGlobals = async (variables: readonly VariableRow[]): Promise<string | undefined> => {
    const outcome = await api.saveTable({ scope: 'global', workspaceId }, variables);
    if (outcome.ok) setGlobals(outcome.variables);
    return outcome.ok ? undefined : outcome.problem;
  };
  const tableAction = async (action: 'persistAll' | 'resetAll'): Promise<void> => {
    const outcome = await api.table({ scope: 'global', workspaceId }, action);
    if (outcome.ok) setGlobals(outcome.variables);
  };
  return {
    selectedId,
    borderColor: effective === undefined ? undefined : colorOf(effective.color),
    environments,
    onPinChanged: () => {
      setPins((count) => count + 1);
    },
    selector: (
      <EnvironmentSelector
        environments={environments}
        effectiveId={effectiveId}
        pin={pin}
        onSelect={setSelectedId}
        onQuickLook={() => {
          void loadGlobals().then(() => {
            setQuickLook(true);
          });
        }}
      />
    ),
    pane: (
      <EnvironmentsPane
        environments={environments}
        activeId={effectiveId}
        problem={problem}
        onCreate={(name) => {
          void api.change({ action: 'create', workspaceId, name }).then((outcome) => {
            setProblem(apply(outcome));
            if (outcome.ok && outcome.changedId !== undefined) setEditingId(outcome.changedId);
          });
        }}
        onActivate={setSelectedId}
        onEdit={setEditingId}
        onDuplicate={(id) => {
          void api.change({ action: 'duplicate', id }).then((outcome) => {
            setProblem(apply(outcome));
          });
        }}
        onDelete={(id) => {
          void api.change({ action: 'remove', id }).then((outcome) => {
            setProblem(apply(outcome));
            if (outcome.ok) setSelectedId((current) => (current === id ? undefined : current));
          });
        }}
      />
    ),
    dialogs: (
      <>
        {editing === undefined ? null : (
          <EnvironmentEditor
            environment={editing}
            onRename={async (name) => {
              const outcome = await api.change({ action: 'rename', id: editing.id, name });
              return apply(outcome);
            }}
            onColor={(color) => {
              void api.change({ action: 'color', id: editing.id, color }).then((outcome) => {
                setProblem(apply(outcome));
              });
            }}
            onSave={saveEnvironment(editing.id)}
            onPersistAll={async () => {
              apply(await api.change({ action: 'persistAll', id: editing.id }));
            }}
            onResetAll={async () => {
              apply(await api.change({ action: 'resetAll', id: editing.id }));
            }}
            onClose={() => {
              setEditingId(undefined);
            }}
          />
        )}
        {globalsOpen ? (
          <GlobalsEditor
            variables={globals}
            onSave={saveGlobals}
            onPersistAll={() => tableAction('persistAll')}
            onResetAll={() => tableAction('resetAll')}
            onClose={() => {
              setGlobalsOpen(false);
            }}
          />
        ) : null}
        {quickLook ? (
          <QuickLook
            environment={effective}
            globals={globals}
            onSaveEnvironment={
              effective === undefined ? () => Promise.resolve(undefined) : saveEnvironment(effective.id)
            }
            onSaveGlobals={saveGlobals}
            onClose={() => {
              setQuickLook(false);
            }}
          />
        ) : null}
      </>
    ),
    globals: {
      pressed: globalsOpen,
      run: () => {
        void loadGlobals().then(() => {
          setGlobalsOpen(true);
        });
      },
    },
  };
}
