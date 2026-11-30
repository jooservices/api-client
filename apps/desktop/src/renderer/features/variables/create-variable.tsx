import { Dialog, useI18n } from '@api-client/ui';
import { useCallback, useState, type ReactNode } from 'react';
import type { CreateOutcome, ScopeChoice, Scopes, VariablesApi, Where } from './api.js';

interface Initial {
  readonly name: string;
  readonly value: string;
}

const MESSAGES: Readonly<Record<string, string>> = {
  NAME_INVALID: 'The name cannot be empty or hold spaces or braces.',
  NAME_TAKEN: 'A variable with this name already exists in that scope.',
  NO_SCOPE: 'That scope is not available for this request.',
};

interface DialogProps {
  readonly initial: Initial;
  readonly scopes: Scopes;
  readonly onCreate: (scope: ScopeChoice, name: string, value: string) => Promise<CreateOutcome>;
  readonly onClose: () => void;
}

/** Asks for the name, the value and the scope of a new variable. */
function CreateVariableDialog({ initial, scopes, onCreate, onClose }: DialogProps): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState(initial.name);
  const [value, setValue] = useState(initial.value);
  const [scope, setScope] = useState<ScopeChoice>(scopes.collection ? 'collection' : 'global');
  const [problem, setProblem] = useState<string | undefined>();
  const noScope = !scopes.global && !scopes.collection;
  return (
    <Dialog title={t('variables.createTitle')} onEscape={onClose}>
      <label>
        {t('variables.name')}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        {t('variables.value')}
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
      </label>
      <label>
        {t('variables.scope')}
        <select
          value={scope}
          onChange={(event) => {
            setScope(event.target.value === 'global' ? 'global' : 'collection');
          }}
        >
          <option value="collection" disabled={!scopes.collection}>
            {t('variables.collection')}
          </option>
          <option value="global" disabled={!scopes.global}>
            {t('variables.global')}
          </option>
        </select>
      </label>
      {problem === undefined ? null : <p role="alert">{MESSAGES[problem] ?? problem}</p>}
      <button
        type="button"
        disabled={noScope}
        onClick={() => {
          void onCreate(scope, name.trim(), value).then((outcome) => {
            if (outcome.ok) onClose();
            else setProblem(outcome.problem);
          });
        }}
      >
        {t('action.create')}
      </button>
      <button type="button" data-autofocus onClick={onClose}>
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}

export interface CreateVariable {
  /** Opens the dialog for a new variable, optionally with a name and a value to start from. */
  readonly open: (initial?: Initial) => void;
  /** The dialog, or nothing while it is closed. */
  readonly dialog: ReactNode;
  /** How many variables were created since the window opened; a check of undefined names runs again when it changes. */
  readonly created: number;
}

const BLANK: Initial = { name: '', value: '' };

/** The create-variable dialog for the scopes of a request; both the undefined-variable notice and Set as variable use it. */
export function useCreateVariable(api: VariablesApi | undefined, where: Where): CreateVariable {
  const [state, setState] = useState<{ readonly initial: Initial; readonly scopes: Scopes } | undefined>();
  const [created, setCreated] = useState(0);
  const { workspaceId, elementId } = where;
  const open = useCallback(
    (initial: Initial = BLANK): void => {
      if (api === undefined) return;
      void api.scopes({ workspaceId, elementId }).then((scopes) => {
        setState({ initial, scopes });
      });
    },
    [api, workspaceId, elementId],
  );
  const dialog =
    api === undefined || state === undefined ? null : (
      <CreateVariableDialog
        initial={state.initial}
        scopes={state.scopes}
        onCreate={async (scope, name, value) => {
          const outcome = await api.create({ workspaceId, elementId }, scope, name, value);
          if (outcome.ok) setCreated((count) => count + 1);
          return outcome;
        }}
        onClose={() => {
          setState(undefined);
        }}
      />
    );
  return { open, dialog, created };
}
