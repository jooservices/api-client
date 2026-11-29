import type { ReactNode } from 'react';
import type { SnapshotFrom } from 'xstate';
import type { ProfilesApi } from '../profiles/api.js';
import { CreateProfileForm } from '../profiles/create-profile-form.js';
import type { ManageApi } from '../profiles/manage-api.js';
import { RecoveryKeyDialog } from '../profiles/recovery-key-dialog.js';
import { RecoveryResetScreen, SignInScreen } from '../profiles/sign-in-screens.js';
import type { SessionMachine, SessionMachineEvent } from './machine.js';
import { RecoveryPrompt, StartScreen } from './screens.js';

export interface FlowProps {
  readonly state: SnapshotFrom<SessionMachine>;
  readonly send: (event: SessionMachineEvent) => void;
  readonly profiles: ProfilesApi;
  readonly manage: ManageApi;
}

/** The screens that come before the workbench: start, profile creation and the recovery of a guest session. */
export function Flow({ state, send, profiles, manage }: FlowProps): ReactNode {
  if (state.matches('start')) {
    return (
      <StartScreen
        profiles={state.context.profiles}
        onContinue={() => {
          send({ type: 'CONTINUE_AS_GUEST' });
        }}
        onCreateProfile={() => {
          send({ type: 'CREATE_PROFILE' });
        }}
        onSignIn={(profileId) => {
          send({ type: 'SIGN_IN', profileId });
        }}
        manage={manage}
        onImported={() => {
          send({ type: 'RELOAD' });
        }}
      />
    );
  }
  const chosen = state.context.profiles.find((profile) => profile.id === state.context.signingIn);
  if (state.matches('signIn') && chosen !== undefined) {
    return (
      <SignInScreen
        profile={chosen}
        failure={state.context.signInFailure}
        onSubmit={(password) => {
          send({ type: 'ATTEMPT', password });
        }}
        onUseRecoveryKey={() => {
          send({ type: 'USE_RECOVERY_KEY' });
        }}
        onBack={() => {
          send({ type: 'BACK' });
        }}
      />
    );
  }
  if (state.matches('recoveryReset') && chosen !== undefined) {
    return (
      <RecoveryResetScreen
        profile={chosen}
        failure={state.context.resetFailure}
        onSubmit={(recoveryKey, newPassword) => {
          send({ type: 'RESET', recoveryKey, newPassword });
        }}
        onBack={() => {
          send({ type: 'BACK' });
        }}
      />
    );
  }
  if (state.matches({ createProfile: 'recoveryKey' })) {
    return (
      <RecoveryKeyDialog
        recoveryKey={state.context.recoveryKey}
        copy={(text) => navigator.clipboard.writeText(text)}
        onSaved={() => {
          send({ type: 'KEY_SAVED' });
        }}
      />
    );
  }
  if (state.matches('createProfile')) {
    return (
      <CreateProfileForm
        check={profiles.check}
        serverErrors={state.context.errors}
        onSubmit={(input) => {
          send({ type: 'SUBMIT', input });
        }}
        onBack={() => {
          send({ type: 'BACK' });
        }}
      />
    );
  }
  if (state.matches('recovery')) {
    return (
      <RecoveryPrompt
        onRecover={() => {
          send({ type: 'RECOVER' });
        }}
        onDecline={() => {
          send({ type: 'DECLINE' });
        }}
      />
    );
  }
  return null;
}
