import type { DraftChange, HttpRequest } from '@api-client/requests';
import type { ReactNode } from 'react';
import { INHERIT_VIEW, type AuthConfigView, type AuthTypeView, type EffectiveAuthView } from './api.js';
import { AuthPanel } from './auth-panel.js';
import { useAuth } from './context.js';
import { useAuthTypes, useEffectiveAuth, useStoredAuth } from './use-auth.js';

/** The saved request this tab belongs to, and the workspace it is saved in; neither exists for a new request. */
export interface AuthTarget {
  readonly elementId?: string | undefined;
  readonly workspaceId?: string | undefined;
}

/** What the Authorization tab and the hidden headers of one request need. */
export interface RequestAuthState {
  readonly types: readonly AuthTypeView[];
  readonly own: AuthConfigView;
  readonly effective: EffectiveAuthView | undefined;
  readonly problem: string | undefined;
  readonly change: (config: AuthConfigView) => void;
  readonly openParent: (id: string) => void;
}

/** A saved request keeps its authorization in the store; a request that is not saved holds it in its draft. */
function ownOf(
  request: HttpRequest,
  elementId: string | undefined,
  stored: AuthConfigView | undefined,
): AuthConfigView | undefined {
  return elementId === undefined ? (request.auth ?? INHERIT_VIEW) : stored;
}

/**
 * The authorization of a request. A saved request keeps its own in the authorization store and saves a change at once;
 * a request that is not saved yet holds it in its draft, and it is stored when the request is saved.
 */
export function useRequestAuth(
  request: HttpRequest,
  edit: (change: DraftChange) => void,
  target: AuthTarget | undefined,
): RequestAuthState | undefined {
  const env = useAuth();
  const elementId = target?.elementId;
  const stored = useStoredAuth(env?.api, elementId, target?.workspaceId);
  const own = ownOf(request, elementId, stored.config);
  const effective = useEffectiveAuth(env?.api, own, elementId);
  const types = useAuthTypes(env?.api);
  if (env === undefined || own === undefined) return undefined;
  const draftChange = (auth: AuthConfigView): void => {
    edit({ kind: 'auth', auth });
  };
  return {
    types,
    own,
    effective,
    problem: stored.problem,
    change: elementId === undefined ? draftChange : stored.change,
    openParent: env.openParent,
  };
}

/** The value of the Authorization header the authorization generates, for the hidden headers view. */
export function authorizationOf(state: RequestAuthState | undefined): string | undefined {
  return state?.effective?.headers.find((header) => header.name.toLowerCase() === 'authorization')?.value;
}

/** The Authorization tab of a request. */
export function RequestAuthTab({ state }: { readonly state: RequestAuthState }): ReactNode {
  return (
    <AuthPanel
      types={state.types}
      config={state.own}
      allowInherit
      effective={state.effective}
      problem={state.problem}
      onChange={state.change}
      onEditInParent={state.openParent}
    />
  );
}
