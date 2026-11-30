import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  ENVIRONMENT_COLOR_NAMES,
  environmentPinChannel,
  environmentPinOfChannel,
  environmentsChangeChannel,
  environmentsListChannel,
  scopeSaveChannel,
  scopeVariablesChannel,
} from '../../../shared/environment-channels.js';

export { ENVIRONMENT_COLOR_NAMES };

export type EnvironmentView = z.infer<typeof environmentsListChannel.response>['environments'][number];
export type VariableRow = EnvironmentView['variables'][number];
export type EnvironmentColorName = EnvironmentView['color'];
export type Pin = NonNullable<Extract<z.infer<typeof environmentPinChannel.response>, { ok: true }>['pin']>;
type Change = z.infer<typeof environmentsChangeChannel.request>;

/** The outcome of a change: the environments of the workspace as they are after it, or why it was refused. */
export type ChangeOutcome =
  | { readonly ok: true; readonly environments: readonly EnvironmentView[]; readonly changedId?: string | undefined }
  | { readonly ok: false; readonly problem: string };

export type TableOutcome =
  { readonly ok: true; readonly variables: readonly VariableRow[] } | { readonly ok: false; readonly problem: string };

/** Which table of variables: the globals of the workspace or the variables of the collection of a saved request. */
export interface ScopeWhere {
  readonly scope: 'global' | 'collection';
  readonly workspaceId?: string | undefined;
  readonly elementId?: string | undefined;
}

/** The environments and the variable tables of the open workspace, as plain functions. */
export interface EnvironmentsApi {
  list(workspaceId: string): Promise<readonly EnvironmentView[]>;
  change(change: Change): Promise<ChangeOutcome>;
  /** Pins an environment to a collection; without an environment the pin is removed. */
  pin(
    collectionId: string,
    environmentId: string | undefined,
    isDefault: boolean,
  ): Promise<{ readonly ok: boolean; readonly pin?: Pin | undefined }>;
  /** The pin of the collection that a saved request or the collection itself belongs to. */
  pinOf(elementId: string): Promise<Pin | undefined>;
  table(where: ScopeWhere, action: 'get' | 'persistAll' | 'resetAll'): Promise<TableOutcome>;
  saveTable(where: ScopeWhere, variables: readonly VariableRow[]): Promise<TableOutcome>;
}

const present = (where: ScopeWhere): { workspaceId?: string; elementId?: string } => ({
  ...(where.workspaceId === undefined ? {} : { workspaceId: where.workspaceId }),
  ...(where.elementId === undefined ? {} : { elementId: where.elementId }),
});

const outcome = <T extends object>(
  reply: ({ ok: true } & T) | { ok: false; problem: string },
): ({ ok: true } & T) | { ok: false; problem: string } => (reply.ok ? reply : { ok: false, problem: reply.problem });

export function createEnvironmentsApi(invoke: Invoke): EnvironmentsApi {
  const call = createClient(invoke);
  return {
    list: async (workspaceId) => {
      try {
        return (await call(environmentsListChannel, { workspaceId })).environments;
      } catch {
        // The list is advice for the selector; when it cannot be read the window has no environments.
        return [];
      }
    },
    change: async (change) => outcome(await call(environmentsChangeChannel, change)),
    pin: async (collectionId, environmentId, isDefault) => {
      const reply = await call(environmentPinChannel, {
        collectionId,
        isDefault,
        ...(environmentId === undefined ? {} : { environmentId }),
      });
      return reply.ok ? { ok: true, pin: reply.pin } : { ok: false };
    },
    pinOf: async (elementId) => {
      try {
        return (await call(environmentPinOfChannel, { elementId })).pin;
      } catch {
        // Without an answer the window shows the environment that was selected.
        return undefined;
      }
    },
    table: async (where, action) =>
      outcome(await call(scopeVariablesChannel, { ...present(where), scope: where.scope, action })),
    saveTable: async (where, variables) =>
      outcome(await call(scopeSaveChannel, { ...present(where), scope: where.scope, variables: [...variables] })),
  };
}
