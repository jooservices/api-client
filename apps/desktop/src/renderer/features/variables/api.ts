import { createClient, type Invoke } from '@api-client/ipc';
import {
  variablesCheckChannel,
  variablesCreateChannel,
  variablesScopesChannel,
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

export type CreateOutcome = { readonly ok: true } | { readonly ok: false; readonly problem: string };

/** The variables of the open workspace, as plain functions. */
export interface VariablesApi {
  /** The names in the texts that no scope defines. */
  undefinedIn(where: Where, texts: readonly string[]): Promise<readonly string[]>;
  /** The scopes a variable can be created in for the request. */
  scopes(where: Where): Promise<Scopes>;
  create(where: Where, scope: ScopeChoice, name: string, value: string): Promise<CreateOutcome>;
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
  };
}
