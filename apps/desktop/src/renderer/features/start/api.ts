import { createClient, type Invoke } from '@api-client/ipc';
import {
  declineRecoveryChannel,
  discardAndQuitChannel,
  recoverChannel,
  sessionChannel,
  startGuestChannel,
} from '../../../shared/channels.js';

export interface SessionSnapshot {
  readonly state: 'start' | 'guest' | 'signedIn' | 'locked' | 'ending';
  readonly profile?:
    | { readonly id: string; readonly name: string; readonly isTemporary: boolean; readonly createdAt: string }
    | undefined;
  readonly abandoned: number;
}

export interface SessionApi {
  get(): Promise<SessionSnapshot>;
  startGuest(): Promise<SessionSnapshot>;
  recover(): Promise<SessionSnapshot>;
  declineRecovery(): Promise<SessionSnapshot>;
  discardAndQuit(): Promise<SessionSnapshot>;
}

/** The session calls of the main process as plain functions. */
export function createSessionApi(invoke: Invoke): SessionApi {
  const call = createClient(invoke);
  return {
    get: () => call(sessionChannel, {}),
    startGuest: () => call(startGuestChannel, {}),
    recover: () => call(recoverChannel, {}),
    declineRecovery: () => call(declineRecoveryChannel, {}),
    discardAndQuit: () => call(discardAndQuitChannel, {}),
  };
}
