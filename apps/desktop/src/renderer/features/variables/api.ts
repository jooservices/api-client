import { createClient, type Invoke } from '@api-client/ipc';
import {
  variablesCheckChannel,
  variablesCreateChannel,
  variablesOverviewChannel,
  variablesScopesChannel,
  variablesSetValueChannel,
} from '../../../shared/variable-channels.js';

/** What identifies the scopes of a request: its workspace and, when it is saved, its element. */
export interface Where {
  readonly workspaceId?: string | undefined;
  readonly elementId?: string | undefined;
  /** The environment the selector holds; the pin of the collection takes its place. */
  readonly environmentId?: string | undefined;
}

export type ScopeChoice = 'global' | 'collection';

export interface Scopes {
  readonly global: boolean;
  readonly collection: boolean;
}

/** How one name stands: its winning scope and current value (a secret carries no value). */
export interface VariableInfo {
  readonly name: string;
  readonly scope: string;
  readonly state: 'resolved' | 'empty';
  readonly value: string;
  readonly secret: boolean;
}

interface VariableRow {
  readonly name: string;
  readonly initialValue: string;
  readonly currentValue: string;
  readonly enabled: boolean;
  readonly type: 'default' | 'secret';
}

/** Every variable that applies to a request, by scope, with the winning value of each name. */
export interface Overview {
  readonly effective: readonly VariableInfo[];
  readonly scopes: readonly { readonly scope: string; readonly variables: readonly VariableRow[] }[];
  readonly dynamic: readonly { readonly name: string; readonly description: string }[];
}

export type CreateOutcome = { readonly ok: true } | { readonly ok: false; readonly problem: string };

/** The variables of the open workspace, as plain functions. */
export interface VariablesApi {
  /** The names in the texts that no scope defines. */
  undefinedIn(where: Where, texts: readonly string[]): Promise<readonly string[]>;
  /** The scopes a variable can be created in for the request. */
  scopes(where: Where): Promise<Scopes>;
  create(where: Where, scope: ScopeChoice, name: string, value: string): Promise<CreateOutcome>;
  /** The variables of every scope for the request, and the dynamic variable names. */
  overview(where: Where): Promise<Overview>;
  /** Changes the current value of a variable; resolves with whether it worked. */
  setValue(where: Where, name: string, value: string): Promise<boolean>;
}

const present = (where: Where): { workspaceId?: string; elementId?: string; environmentId?: string } => ({
  ...(where.workspaceId === undefined ? {} : { workspaceId: where.workspaceId }),
  ...(where.elementId === undefined ? {} : { elementId: where.elementId }),
  ...(where.environmentId === undefined ? {} : { environmentId: where.environmentId }),
});

export function createVariablesApi(invoke: Invoke): VariablesApi {
  const call = createClient(invoke);
  return {
    undefinedIn: async (where, texts) => {
      try {
        return (await call(variablesCheckChannel, { ...present(where), texts: [...texts] })).undefinedNames;
      } catch {
        // The notice is advice only: when the check cannot be answered nothing is flagged.
        return [];
      }
    },
    scopes: (where) => call(variablesScopesChannel, present(where)),
    create: async (where, scope, name, value) => {
      const outcome = await call(variablesCreateChannel, { ...present(where), scope, name, value });
      return outcome.ok ? { ok: true } : { ok: false, problem: outcome.problem };
    },
    overview: (where) => call(variablesOverviewChannel, present(where)),
    setValue: async (where, name, value) =>
      (await call(variablesSetValueChannel, { ...present(where), name, value })).ok,
  };
}
