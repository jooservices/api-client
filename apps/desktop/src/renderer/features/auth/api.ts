import { createClient, type Invoke } from '@api-client/ipc';
import {
  authChooseKeyFileChannel,
  authEffectiveChannel,
  authGetChannel,
  authSetChannel,
  authTypesChannel,
  type AuthConfigMessage,
} from '../../../shared/auth-channels.js';

/** The authorization of a request, folder or collection: a type and the values of its fields. */
export type AuthConfigView = AuthConfigMessage;

/** One entry of the Auth Type dropdown. */
export interface AuthTypeView {
  readonly id: string;
  readonly label: string;
  readonly help: string;
  readonly helpUrl: string;
  readonly available: boolean;
  readonly inheritOnly?: boolean | undefined;
}

/** What a request would use: who provides it and the headers it generates. */
export interface EffectiveAuthView {
  readonly source: 'own' | 'ancestor' | 'none';
  readonly provider?: { readonly id: string; readonly name: string; readonly kind: string } | undefined;
  readonly headers: readonly { readonly name: string; readonly value: string }[];
}

type SaveAuthOutcome =
  { readonly ok: true; readonly config: AuthConfigView } | { readonly ok: false; readonly message: string };

/** The authorization of the elements of the tree, as plain functions. */
export interface AuthApi {
  types(): Promise<readonly AuthTypeView[]>;
  get(ownerId: string): Promise<AuthConfigView>;
  set(ownerId: string, workspaceId: string, config: AuthConfigView): Promise<SaveAuthOutcome>;
  effective(own: AuthConfigView, elementId: string | undefined): Promise<EffectiveAuthView>;
  /** Asks for a private key file and returns its text; undefined when the person cancels. */
  chooseKeyFile(): Promise<string | undefined>;
}

export function createAuthApi(invoke: Invoke): AuthApi {
  const call = createClient(invoke);
  return {
    types: async () => (await call(authTypesChannel, {})).types,
    get: async (ownerId) => (await call(authGetChannel, { ownerId })).config,
    set: (ownerId, workspaceId, config) => call(authSetChannel, { ownerId, workspaceId, config }),
    effective: (own, elementId) =>
      call(authEffectiveChannel, { own, ...(elementId === undefined ? {} : { elementId }) }),
    chooseKeyFile: async () => (await call(authChooseKeyFileChannel, {})).text,
  };
}

/** A request that follows its parent. */
export const INHERIT_VIEW: AuthConfigView = { type: 'inherit', fields: {} };
